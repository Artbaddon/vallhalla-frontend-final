import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import {
  parkingAPI,
  vehicleTypesAPI,
  ownersAPI,
  paymentsAPI,
} from "../../../services/api";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import useFeatureAccess from "../../../hooks/useFeatureAccess";
import { useAuth } from "../../../contexts/AuthContext";
import ParkingModal from "./ParkingModal";
import "./Parking.css";

// Assignment Modal Component
const AssignModal = ({
  show,
  parking,
  owners,
  vehicleTypes,
  onClose,
  onSubmit,
}) => {
  const [selectedOwnerId, setSelectedOwnerId] = useState("");
  const [selectedVehicleTypeId, setSelectedVehicleTypeId] = useState("");
  const [loading, setLoading] = useState(false);

  // Initialize vehicle type from parking if available
  useEffect(() => {
    if (parking?.Vehicle_type_ID_FK) {
      setSelectedVehicleTypeId(parking.Vehicle_type_ID_FK.toString());
    }
  }, [parking]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedOwnerId) {
      alert("Por favor seleccione un propietario");
      return;
    }
    if (!selectedVehicleTypeId) {
      alert("Por favor seleccione un tipo de vehículo");
      return;
    }

    setLoading(true);
    try {
      await onSubmit(selectedOwnerId, selectedVehicleTypeId);
    } catch (error) {
      console.error("Error in assignment:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (!loading) {
      setSelectedOwnerId("");
      setSelectedVehicleTypeId("");
      onClose();
    }
  };

  if (!show) return null;

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div className="modal-container" style={{ maxWidth: "500px" }}>
        <div className="modal-header">
          <h2>Asignar Propietario</h2>
          <button
            type="button"
            className="btn-close"
            onClick={handleClose}
            disabled={loading}
          >
            <i className="bi bi-x"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label className="form-label">
                Parqueadero: <strong>#{parking?.Parking_number}</strong>
              </label>
            </div>

            <div className="form-group">
              <label htmlFor="owner-select" className="form-label">
                Seleccionar Propietario <span className="required">*</span>
              </label>
              <select
                id="owner-select"
                className="form-select"
                value={selectedOwnerId}
                onChange={(e) => setSelectedOwnerId(e.target.value)}
                disabled={loading}
                required
              >
                <option value="">Seleccionar propietario...</option>
                {owners.map((owner) => (
                  <option key={owner.Owner_id} value={owner.Owner_id}>
                    {owner.Users_name} - {owner.Users_email}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="vehicle-type-select" className="form-label">
                Tipo de Vehículo <span className="required">*</span>
              </label>
              <select
                id="vehicle-type-select"
                className="form-select"
                value={selectedVehicleTypeId}
                onChange={(e) => setSelectedVehicleTypeId(e.target.value)}
                disabled={loading}
                required
              >
                <option value="">Seleccionar tipo de vehículo...</option>
                {vehicleTypes.map((type) => (
                  <option
                    key={type.Vehicle_type_id}
                    value={type.Vehicle_type_id}
                  >
                    {type.Vehicle_type_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleClose}
              disabled={loading}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || !selectedOwnerId || !selectedVehicleTypeId}
            >
              {loading ? (
                <>
                  <span
                    className="spinner-border spinner-border-sm me-2"
                    role="status"
                  ></span>
                  Asignando...
                </>
              ) : (
                <>
                  <i className="bi bi-person-plus me-2"></i>
                  Asignar
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Parking = () => {
  const { can: parkingCan, roleKey } = useFeatureAccess("parking");
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const canView = parkingCan.canView;
  const canCreate = parkingCan.canCreate;
  const canEdit = parkingCan.canEdit;
  const canDelete = parkingCan.canDelete;
  const isAdminRole = roleKey === "ADMIN";
  const isOwnerRole = roleKey === "OWNER";
  const isSecurityRole = roleKey === "SECURITY";

  const [showModal, setShowModal] = useState(false);
  const [editingParking, setEditingParking] = useState(null);
  const [modalMode, setModalMode] = useState("create");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assigningParking, setAssigningParking] = useState(null);

  // Fetch parking spots - backend handles role-based filtering automatically
  const {
    data: parkingResponse,
    isLoading,
    error,
  } = useQuery(
    ["parking", user?.Owner_id, user?.userId],
    async () => {
      // Backend returns filtered data based on authenticated user's role:
      // - Admin/Security: All parkings
      // - Owner: Their assigned parkings + available ones
      return await parkingAPI.getAll();
    },
    {
      enabled: Boolean(canView),
      onError: (err) => {
        console.error("❌ Error fetching parking:", err);
        console.error("❌ Error details:", err.response?.data);
      },
    }
  );

  // Fetch vehicle types
  const { data: vehicleTypesResponse } = useQuery(
    "vehicleTypes",
    () => vehicleTypesAPI.getAll(),
    { enabled: canView }
  );

  // Fetch owners (for admin only)
  const { data: ownersResponse } = useQuery(
    "owners",
    () => ownersAPI.getDetails(),
    { enabled: isAdminRole }
  );

  const parkingSpots = parkingResponse?.data || [];
  const vehicleTypes = vehicleTypesResponse?.data || [];
  const owners = ownersResponse || [];

  // Delete mutation
  const deleteMutation = useMutation((id) => parkingAPI.delete(id), {
    onSuccess: () => {
      queryClient.invalidateQueries("parking");
      toast.success("Parqueadero eliminado exitosamente");
    },
    onError: (error) => {
      toast.error("Error al eliminar: " + error.message);
    },
  });

  // Reserve/Pay mutation (for owners) - Two-step process:
  // Step 1: Create payment record
  const createPaymentMutation = useMutation(
    (paymentData) => paymentsAPI.create(paymentData),
    {
      onError: (error) => {
        console.error("❌ Error creating payment:", error);
        toast.error("Error al crear el registro de pago");
      },
    }
  );

  // Step 2: Assign parking to owner
  const assignParkingMutation = useMutation(
    (assignData) => parkingAPI.reserve(assignData),
    {
      onSuccess: () => {
        queryClient.invalidateQueries("parking");
        toast.success("¡Parqueadero reservado y pagado exitosamente!");
        Swal.fire({
          icon: "success",
          title: "¡Reserva Exitosa!",
          text: "El parqueadero ha sido asignado a tu nombre.",
          confirmButtonText: "Entendido",
        });
      },
      onError: (error) => {
        console.error("❌ Error assigning parking:", error);
        toast.error("Error al asignar el parqueadero");
      },
    }
  );

  const handleCreate = () => {
    if (!canCreate || !isAdminRole) {
      toast.error("Solo los administradores pueden crear parqueaderos");
      return;
    }
    setEditingParking(null);
    setModalMode("create");
    setShowModal(true);
  };

  const handleEdit = (parking) => {
    if (!canEdit || !isAdminRole) {
      toast.error("Solo los administradores pueden editar parqueaderos");
      return;
    }
    setEditingParking(parking);
    setModalMode("edit");
    setShowModal(true);
  };

  const handleView = (parking) => {
    setEditingParking(parking);
    setModalMode("view");
    setShowModal(true);
  };

  const handleDelete = async (parking) => {
    if (!canDelete || !isAdminRole) {
      toast.error("Solo los administradores pueden eliminar parqueaderos");
      return;
    }

    const result = await Swal.fire({
      title: "¿Está seguro?",
      text: `¿Desea eliminar el parqueadero #${parking.Parking_number}?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      cancelButtonColor: "#6c757d",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
    });

    if (result.isConfirmed) {
      deleteMutation.mutate(parking.Parking_id);
    }
  };

  // Owner reserves/pays for a parking spot
  const handleReserve = async (parking) => {
    if (!isOwnerRole) {
      toast.error("Solo los propietarios pueden reservar parqueaderos");
      return;
    }

    const result = await Swal.fire({
      title: "Reservar Parqueadero",
      html: `
      <div class="text-start">
        <p><strong>Número:</strong> #${parking.Parking_number}</p>
        <p><strong>Tipo:</strong> ${parking.Parking_type_name}</p>
        <p><strong>Precio:</strong> $${(50000).toLocaleString()} COP/mes</p>
        <hr>
        <p class="text-muted">Al confirmar, se procesará el pago y el parqueadero será asignado a tu nombre.</p>
      </div>
    `,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Pagar y Reservar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#28a745",
    });

    if (result.isConfirmed) {
      try {
        // Step 1: Create payment record
        const paymentData = {
          amount: 50000,
          owner_id: user?.Owner_id,
          payment_method: "NEQUI",
          item_type: "parking",
          item_id: parking.Parking_id,
          customer_email: user?.email || "cliente@ejemplo.com",
          customer_data: {
            phone: "3991111111",
          },
        };

        console.log("💰 Creating payment:", paymentData);
        await createPaymentMutation.mutateAsync(paymentData);

        // Step 2: Assign parking to owner - ESTRUCTURA CORREGIDA
        const assignData = {
          parking_id: parking.Parking_id, // ← CORREGIDO: parking_id (no parkingId)
          user_id: user?.userId, // ← CORREGIDO: user_id (no userId)
          vehicle_id: parking.Vehicle_type_ID_FK || 1, // ← CORREGIDO: vehicle_id (no vehicleTypeId)
          start_date: "2025-11-23 4:00:00",
          end_date: "2025-11-24 12:30:00",
        };

        console.log("🅿️ Assigning parking:", assignData);
        await assignParkingMutation.mutateAsync(assignData);
      } catch (error) {
        console.error("❌ Error in reservation process:", error);
        toast.error("Error al procesar la reserva");
      }
    }
  };

  const handleModalSubmit = async (data) => {
    try {
      if (modalMode === "create") {
        if (!canCreate) return;
        await parkingAPI.create(data);
        toast.success("Parqueadero creado exitosamente");
      } else if (modalMode === "edit") {
        if (!canEdit) return;
        await parkingAPI.update(editingParking.Parking_id, data);
        toast.success("Parqueadero actualizado exitosamente");
      }
      setShowModal(false);
      queryClient.invalidateQueries("parking");
    } catch (err) {
      console.error("Error saving parking:", err);

      const errorMessage =
        err.response?.data?.error || err.response?.data?.message || err.message;

      if (
        errorMessage.includes("Duplicate entry") &&
        errorMessage.includes("Parking_number")
      ) {
        throw new Error("Ya existe un parqueadero con ese número.");
      } else {
        throw new Error(`Error al guardar: ${errorMessage}`);
      }
    }
  };

  const handleModalClose = () => {
    setShowModal(false);
    setEditingParking(null);
  };

  // Assign mutation (admin only)
  const assignMutation = useMutation(
    ({ parkingId, data }) => parkingAPI.update(parkingId, data),
    {
      onSuccess: () => {
        queryClient.invalidateQueries("parking");
        toast.success("Parqueadero asignado exitosamente");
        setShowAssignModal(false);
        setAssigningParking(null);
      },
      onError: (error) => {
        toast.error("Error al asignar: " + error.message);
      },
    }
  );

  const handleAssign = (parking) => {
    if (!isAdminRole) {
      toast.error("Solo los administradores pueden asignar parqueaderos");
      return;
    }
    setAssigningParking(parking);
    setShowAssignModal(true);
  };

  const handleAssignSubmit = async (ownerId, vehicleTypeId) => {
    if (!isAdminRole) return;

    try {
      const selectedOwner = owners.find(
        (owner) => owner.Owner_id === parseInt(ownerId)
      );
      if (!selectedOwner) {
        toast.error("Propietario no encontrado");
        return;
      }

      const userId =
        selectedOwner.User_FK_ID ??
        selectedOwner.user_id ??
        selectedOwner.User_id;
      if (!userId) {
        toast.error(
          "El propietario seleccionado no tiene un ID de usuario válido"
        );
        return;
      }

      const updatePayload = {
        number: assigningParking.Parking_number,
        type_id: assigningParking.Parking_type_ID_FK,
        status_id: 2, // Occupied
        vehicle_type_id: parseInt(vehicleTypeId),
        user_id: parseInt(userId),
      };

      assignMutation.mutate({
        parkingId: assigningParking.Parking_id,
        data: updatePayload,
      });
    } catch (error) {
      toast.error("Error al asignar el parqueadero: " + error.message);
    }
  };

  const handleUnassign = async (parking) => {
    if (!isAdminRole) {
      toast.error("Solo los administradores pueden desasignar parqueaderos");
      return;
    }

    const result = await Swal.fire({
      title: "¿Desasignar parqueadero?",
      text: `¿Está seguro de liberar el parqueadero #${parking.Parking_number}?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sí, desasignar",
      cancelButtonText: "Cancelar",
    });

    if (result.isConfirmed) {
      try {
        const updatePayload = {
          number: parking.Parking_number,
          type_id: parking.Parking_type_ID_FK,
          status_id: 1, // Available
          vehicle_type_id: parking.Vehicle_type_ID_FK,
          user_id: null,
        };

        await parkingAPI.update(parking.Parking_id, updatePayload);
        queryClient.invalidateQueries("parking");
        toast.success("Parqueadero liberado exitosamente");
      } catch (error) {
        toast.error("Error al desasignar: " + error.message);
      }
    }
  };

  const getStatusBadge = (statusName) => {
    // Debug: log status names to see what we're getting from backend
    if (import.meta.env.DEV && statusName) {
      console.log("🔍 Status name received:", statusName);
    }

    const statusConfig = {
      // English names (as they come from database)
      Available: {
        class: "success",
        icon: "check-circle",
        label: "Disponible",
      },
      Occupied: { class: "danger", icon: "x-circle", label: "Ocupado" },
      Reserved: { class: "warning", icon: "clock", label: "Reservado" },
      Maintenance: {
        class: "secondary",
        icon: "tools",
        label: "Mantenimiento",
      },
      Visitor: { class: "info", icon: "person", label: "Visitante" },
      // Spanish names (in case they come translated)
      Disponible: {
        class: "success",
        icon: "check-circle",
        label: "Disponible",
      },
      Ocupado: { class: "danger", icon: "x-circle", label: "Ocupado" },
      Reservado: { class: "warning", icon: "clock", label: "Reservado" },
      Mantenimiento: {
        class: "secondary",
        icon: "tools",
        label: "Mantenimiento",
      },
      Visitante: { class: "info", icon: "person", label: "Visitante" },
    };

    const config = statusConfig[statusName] || {
      class: "secondary",
      icon: "question-circle",
      label: statusName || "Desconocido",
    };

    return (
      <span className={`badge bg-${config.class}`}>
        <i className={`bi bi-${config.icon} me-1`}></i>
        {config.label}
      </span>
    );
  };

  const getTypeBadge = (typeName) => {
    // Debug: log type names to see what we're getting from backend
    if (import.meta.env.DEV && typeName) {
      console.log("🔍 Type name received:", typeName);
    }

    const typeConfig = {
      // English names (as they come from database)
      Resident: { class: "primary", icon: "house", label: "Residente" },
      Visitor: { class: "info", icon: "person", label: "Visitante" },
      Handicapped: {
        class: "success",
        icon: "universal-access",
        label: "Discapacitado",
      },
      Motorcycle: { class: "warning", icon: "bicycle", label: "Motocicleta" },
      Loading: { class: "secondary", icon: "truck", label: "Carga" },
      Regular: { class: "primary", icon: "car-front", label: "Regular" },
      // Spanish names (in case they come translated)
      Residente: { class: "primary", icon: "house", label: "Residente" },
      Visitante: { class: "info", icon: "person", label: "Visitante" },
      Discapacitado: {
        class: "success",
        icon: "universal-access",
        label: "Discapacitado",
      },
      Motocicleta: { class: "warning", icon: "bicycle", label: "Motocicleta" },
      Carga: { class: "secondary", icon: "truck", label: "Carga" },
    };

    const config = typeConfig[typeName] || {
      class: "secondary",
      icon: "car-front",
      label: typeName || "Desconocido",
    };

    return (
      <span className={`badge bg-${config.class}`}>
        <i className={`bi bi-${config.icon} me-1`}></i>
        {config.label}
      </span>
    );
  };

  const filteredParkingSpots = parkingSpots.filter((spot) => {
    const matchesSearch =
      spot.Parking_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      spot.Parking_status_name?.toLowerCase().includes(
        searchTerm.toLowerCase()
      ) ||
      spot.Parking_type_name?.toLowerCase().includes(
        searchTerm.toLowerCase()
      ) ||
      spot.Vehicle_type_name?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === "all" || spot.Parking_status_name === statusFilter;
    const matchesType =
      typeFilter === "all" || spot.Parking_type_name === typeFilter;

    return matchesSearch && matchesStatus && matchesType;
  });

  const getUniqueStatuses = () => {
    const statuses = [
      ...new Set(
        parkingSpots.map((spot) => spot.Parking_status_name).filter(Boolean)
      ),
    ];
    return statuses;
  };

  const getUniqueTypes = () => {
    const types = [
      ...new Set(
        parkingSpots.map((spot) => spot.Parking_type_name).filter(Boolean)
      ),
    ];
    return types;
  };

  if (isLoading) {
    return (
      <div className="parking-page">
        <div
          className="d-flex justify-content-center align-items-center"
          style={{ minHeight: "400px" }}
        >
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Cargando...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="parking-page">
        <div className="alert alert-danger" role="alert">
          <i className="bi bi-exclamation-triangle me-2"></i>
          {error.message || "Error al cargar los datos"}
          <button
            className="btn btn-outline-danger ms-2"
            onClick={() => queryClient.invalidateQueries("parking")}
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="parking-page">
      <div className="page-header">
        <div className="header-content">
          <h1>
            {isAdminRole
              ? "Gestión de Parqueaderos"
              : isOwnerRole
              ? "Mis Parqueaderos"
              : "Parqueaderos"}
          </h1>
          <p className="text-muted">
            {isAdminRole
              ? "Administre los espacios de estacionamiento del conjunto residencial"
              : isOwnerRole
              ? "Reserva y gestiona tus espacios de parqueadero"
              : "Vista de parqueaderos del conjunto residencial"}
          </p>
        </div>
        {canCreate && isAdminRole && (
          <button className="btn btn-outline-primary" onClick={handleCreate}>
            <i className="bi bi-plus-lg"></i> Nuevo Parqueadero
          </button>
        )}
      </div>

      <div className="filters-section">
        <div className="row g-3">
          <div className="col-md-4">
            <div className="search-box">
              <i className="bi bi-search"></i>
              <input
                type="text"
                className="form-control"
                placeholder="Buscar parqueadero..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Todos los estados</option>
              {getUniqueStatuses().map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="all">Todos los tipos</option>
              {getUniqueTypes().map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <button
              className="btn btn-outline-secondary w-100"
              onClick={() => queryClient.invalidateQueries("parking")}
            >
              <i className="bi bi-arrow-clockwise"></i> Actualizar
            </button>
          </div>
        </div>
      </div>

      <div className="parking-grid">
        {filteredParkingSpots.length === 0 ? (
          <div className="empty-state">
            <i className="bi bi-car-front display-1 text-muted"></i>
            <h3>No hay parqueaderos</h3>
            <p className="text-muted">
              {searchTerm || statusFilter !== "all" || typeFilter !== "all"
                ? "No se encontraron parqueaderos con los filtros aplicados"
                : "Aún no hay parqueaderos registrados"}
            </p>
            {!searchTerm &&
              statusFilter === "all" &&
              typeFilter === "all" &&
              canCreate && (
                <button className="btn btn-primary" onClick={handleCreate}>
                  <i className="bi bi-plus-lg"></i> Crear primer parqueadero
                </button>
              )}
          </div>
        ) : (
          <div className="row g-4">
            {filteredParkingSpots.map((spot) => {
              // Debug: log each parking spot to see button visibility logic
              if (import.meta.env.DEV) {
                console.log("🔍 Parking spot debug:", {
                  number: spot.Parking_number,
                  status: spot.Parking_status_name,
                  hasOwner: !!spot.User_ID_FK,
                  User_ID_FK: spot.User_ID_FK,
                  shouldShowAssign:
                    !spot.User_ID_FK &&
                    spot.Parking_status_name === "Available",
                  shouldShowUnassign:
                    spot.User_ID_FK && spot.Parking_status_name === "Occupied",
                });
              }

              return (
                <div
                  key={spot.Parking_id}
                  className="col-xl-3 col-lg-4 col-md-6"
                >
                  <div className="parking-card">
                    <div className="card-header">
                      <div className="parking-number">
                        <i className="bi bi-car-front"></i>
                        <span>#{spot.Parking_number}</span>
                      </div>
                      <div className="card-actions">
                        {/* View button - all roles */}
                        <button
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => handleView(spot)}
                          title="Ver detalles"
                        >
                          <i className="bi bi-eye"></i>
                        </button>

                        {/* Admin-only actions */}
                        {isAdminRole && (
                          <>
                            <button
                              className="btn btn-sm btn-outline-secondary"
                              onClick={() => handleEdit(spot)}
                              title="Editar"
                            >
                              <i className="bi bi-pencil"></i>
                            </button>

                            {/* Unassign button for occupied parking */}
                            {spot.User_ID_FK &&
                              (spot.Parking_status_name === "Occupied" ||
                                spot.Parking_status_name === "Ocupado") && (
                                <button
                                  className="btn btn-sm btn-outline-warning"
                                  onClick={() => handleUnassign(spot)}
                                  title="Desasignar propietario"
                                >
                                  <i className="bi bi-person-dash"></i>
                                </button>
                              )}

                            {/* Assign button for available parking */}
                            {!spot.User_ID_FK &&
                              (spot.Parking_status_name === "Available" ||
                                spot.Parking_status_name === "Disponible") && (
                                <button
                                  className="btn btn-sm btn-outline-success"
                                  onClick={() => handleAssign(spot)}
                                  title="Asignar propietario"
                                >
                                  <i className="bi bi-person-plus"></i>
                                </button>
                              )}

                            <button
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => handleDelete(spot)}
                              title="Eliminar"
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          </>
                        )}

                        {/* Owner - Reserve button for available parking */}
                        {isOwnerRole &&
                          !isAdminRole &&
                          !spot.User_ID_FK &&
                          (spot.Parking_status_name === "Available" ||
                            spot.Parking_status_name === "Disponible") && (
                            <button
                              className="btn btn-sm btn-success"
                              onClick={() => handleReserve(spot)}
                              title="Reservar y Pagar"
                            >
                              <i className="bi bi-credit-card me-1"></i>
                              Reservar
                            </button>
                          )}

                        {/* Owner - Show badge for their own parking */}
                        {isOwnerRole && !isAdminRole && spot.User_ID_FK && (
                          <span className="badge bg-info">
                            <i className="bi bi-check-circle me-1"></i>
                            Tu parqueadero
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="card-body">
                      <div className="parking-info">
                        <div className="info-item">
                          <span className="label">Estado:</span>
                          <div className="status-toggle-container">
                            {getStatusBadge(spot.Parking_status_name)}
                          </div>
                        </div>
                        <div className="info-item">
                          <span className="label">Tipo:</span>
                          {getTypeBadge(spot.Parking_type_name)}
                        </div>
                        {spot.Vehicle_type_name && (
                          <div className="info-item">
                            <span className="label">Vehículo:</span>
                            <span className="value">
                              {spot.Vehicle_type_name}
                            </span>
                          </div>
                        )}
                        <div className="info-item">
                          <span className="label">Propietario:</span>
                          <span className="value">
                            {spot.User_ID_FK ? (
                              <span className="badge bg-info">
                                <i className="bi bi-person-check me-1"></i>
                                Asignado
                              </span>
                            ) : (
                              <span className="badge bg-secondary">
                                <i className="bi bi-person-x me-1"></i>
                                Sin asignar
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="parking-stats">
        <div className="row g-3">
          <div className="col-md-3">
            <div className="stat-card">
              <div className="stat-icon bg-primary">
                <i className="bi bi-car-front"></i>
              </div>
              <div className="stat-info">
                <h3>{parkingSpots.length}</h3>
                <p>Total Parqueaderos</p>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="stat-card">
              <div className="stat-icon bg-success">
                <i className="bi bi-check-circle"></i>
              </div>
              <div className="stat-info">
                <h3>
                  {
                    parkingSpots.filter(
                      (spot) =>
                        spot.Parking_status_name === "Available" ||
                        spot.Parking_status_name === "Disponible"
                    ).length
                  }
                </h3>
                <p>Disponibles</p>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="stat-card">
              <div className="stat-icon bg-danger">
                <i className="bi bi-x-circle"></i>
              </div>
              <div className="stat-info">
                <h3>
                  {
                    parkingSpots.filter(
                      (spot) =>
                        spot.Parking_status_name === "Occupied" ||
                        spot.Parking_status_name === "Ocupado"
                    ).length
                  }
                </h3>
                <p>Ocupados</p>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="stat-card">
              <div className="stat-icon bg-warning">
                <i className="bi bi-clock"></i>
              </div>
              <div className="stat-info">
                <h3>
                  {
                    parkingSpots.filter(
                      (spot) =>
                        spot.Parking_status_name === "Reserved" ||
                        spot.Parking_status_name === "Reservado"
                    ).length
                  }
                </h3>
                <p>Reservados</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showModal && (
        <ParkingModal
          show={showModal}
          mode={modalMode}
          parking={editingParking}
          vehicleTypes={vehicleTypes}
          owners={owners}
          onClose={handleModalClose}
          onSubmit={handleModalSubmit}
          isLoading={isLoading}
        />
      )}

      {showAssignModal && (
        <AssignModal
          show={showAssignModal}
          parking={assigningParking}
          owners={owners}
          vehicleTypes={vehicleTypes}
          onClose={() => setShowAssignModal(false)}
          onSubmit={handleAssignSubmit}
        />
      )}
    </div>
  );
};

export default Parking;
