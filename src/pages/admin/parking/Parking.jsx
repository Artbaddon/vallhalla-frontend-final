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
    (paymentData) => paymentsAPI.parking(paymentData),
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

    // Paso 1: Solicitar datos del usuario
    const { value: formData } = await Swal.fire({
      title: "Reservar Parqueadero",
      html: `
      <div class="text-start mb-3">
        <p><strong>Número:</strong> #${parking.Parking_number}</p>
        <p><strong>Tipo:</strong> ${parking.Parking_type_name}</p>
        <p><strong>Precio:</strong> $${(50000).toLocaleString()} COP/mes</p>
      </div>
      <div class="mb-3">
        <label for="customer-phone" class="form-label small">Teléfono Nequi *</label>
        <input 
          type="tel" 
          id="customer-phone" 
          class="form-control" 
          placeholder="3001234567" 
          required
        >
        <small class="text-muted">Número registrado en Nequi</small>
      </div>
      <div class="mb-3">
        <label for="customer-email" class="form-label small">Email para recibo *</label>
        <input 
          type="email" 
          id="customer-email" 
          class="form-control" 
          placeholder="correo@ejemplo.com" 
          value="${user?.email || ""}"
          required
        >
      </div>
      <div class="mb-3">
        <label for="months" class="form-label small">Meses a reservar *</label>
        <select id="months" class="form-select">
          <option value="1" selected>1 mes</option>
          <option value="3">3 meses</option>
          <option value="6">6 meses</option>
          <option value="12">12 meses</option>
        </select>
      </div>
    `,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Continuar al pago",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#28a745",
      preConfirm: () => {
        const phone = document.getElementById("customer-phone").value;
        const email = document.getElementById("customer-email").value;
        const months = document.getElementById("months").value;

        if (!phone || phone.replace(/\D/g, "").length < 10) {
          Swal.showValidationMessage("Teléfono inválido (mínimo 10 dígitos)");
          return false;
        }

        if (!email || !email.includes("@")) {
          Swal.showValidationMessage("Email inválido");
          return false;
        }

        return {
          phone: phone.replace(/\D/g, ""), // Solo números
          email,
          months: parseInt(months),
        };
      },
    });

    if (!formData) return; // Usuario canceló

    const { phone, email, months } = formData;
    const totalAmount = 50000 * months;

    // Paso 2: Confirmar el pago
    const confirmResult = await Swal.fire({
      title: "Confirmar Reserva",
      html: `
      <div class="text-start">
        <p><strong>Número:</strong> #${parking.Parking_number}</p>
        <p><strong>Tipo:</strong> ${parking.Parking_type_name}</p>
        <p><strong>Duración:</strong> ${months} mes${months > 1 ? "es" : ""}</p>
        <p><strong>Total a pagar:</strong> $${totalAmount.toLocaleString()} COP</p>
        <p><strong>Teléfono:</strong> ${phone}</p>
        <p><strong>Email:</strong> ${email}</p>
        <hr>
        <p class="text-muted">Al confirmar, serás redirigido a Nequi para autorizar el pago.</p>
      </div>
    `,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Pagar con Nequi",
      cancelButtonText: "Volver",
      confirmButtonColor: "#28a745",
    });

    if (!confirmResult.isConfirmed) return;

    try {
      // Paso 3: Crear registro de pago
      const paymentData = {
        amount: totalAmount,
        owner_id: user?.Owner_id,
        payment_method: "NEQUI",
        item_type: "parking",
        item_id: parking.Parking_id,
        customer_email: email,
        customer_data: {
          phone: phone,
          months: months,
        },
        description: `Reserva parqueadero #${
          parking.Parking_number
        } por ${months} mes${months > 1 ? "es" : ""}`,
      };

      console.log("💰 Creating payment:", paymentData);
      const paymentResponse = await createPaymentMutation.mutateAsync(
        paymentData
      );

      // Verificar si el pago se creó correctamente
      if (!paymentResponse?.success) {
        throw new Error(paymentResponse?.message || "Error al crear el pago");
      }

      // Obtener referencia del pago para polling
      const reference =
        paymentResponse.data?.reference ||
        paymentResponse.reference ||
        `PAY_${Date.now()}_${parking.Parking_id}`;

      console.log("🔍 Referencia obtenida:", reference);

      // Paso 4: Mostrar modal de procesamiento
      Swal.fire({
        title: "Procesando pago...",
        html: `
        <div class="text-center">
          <div class="spinner-border text-primary mb-3" role="status">
            <span class="visually-hidden">Loading...</span>
          </div>
          <p>Enviando solicitud de pago a Nequi...</p>
          <p class="text-muted small">Por favor espera</p>
        </div>
      `,
        showConfirmButton: false,
        allowOutsideClick: false,
      });

      // Simular tiempo de envío a Wompi
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Paso 5: Hacer polling para verificar estado del pago
      const pollResult = await pollPaymentStatus(reference);

      // Cerrar modal de procesamiento
      Swal.close();

      if (pollResult.success) {
        // PAGO EXITOSO - Asignar parqueadero
        const currentDate = new Date();
        const endDate = new Date();
        endDate.setMonth(endDate.getMonth() + months);

        const assignData = {
          parking_id: parking.Parking_id,
          user_id: user?.userId,
          vehicle_id: parking.Vehicle_type_ID_FK || 1,
          start_date: currentDate.toISOString().slice(0, 19).replace("T", " "),
          end_date: endDate.toISOString().slice(0, 19).replace("T", " "),
          amount: totalAmount,
          payment_reference: reference,
          status: "active",
        };

        console.log("🅿️ Assigning parking:", assignData);
        const assignResponse = await assignParkingMutation.mutateAsync(
          assignData
        );

        // Verificar si la asignación fue exitosa
        if (!assignResponse?.success) {
          throw new Error(
            assignResponse?.error || "Error al asignar el parqueadero"
          );
        }

        // Mostrar éxito
        Swal.fire({
          icon: "success",
          title: "¡Reserva Exitosa!",
          html: `
          <div class="text-start">
            <p>✅ Parqueadero reservado exitosamente</p>
            <div class="alert alert-success mt-3">
              <p class="mb-1"><strong>Parqueadero:</strong> #${
                parking.Parking_number
              }</p>
              <p class="mb-1"><strong>Duración:</strong> ${months} mes${
            months > 1 ? "es" : ""
          }</p>
              <p class="mb-1"><strong>Válido hasta:</strong> ${endDate.toLocaleDateString(
                "es-ES"
              )}</p>
              <p class="mb-0"><strong>Referencia:</strong> ${reference}</p>
            </div>
          </div>
        `,
          confirmButtonText: "Aceptar",
          confirmButtonColor: "#28a745",
        });

        toast.success("¡Parqueadero reservado exitosamente!");

        // Recargar datos
        queryClient.invalidateQueries("parkings");
        queryClient.invalidateQueries("owner-parkings");
      } else {
        // PAGO FALLIDO
        let message = "No se pudo procesar el pago.";

        if (pollResult.reason === "rejected") {
          message = "El pago fue rechazado.";
        } else if (pollResult.reason === "timeout") {
          message = "Tiempo de espera agotado. El pago podría estar pendiente.";
        }

        Swal.fire({
          icon: "error",
          title: "Pago no procesado",
          html: `
          <div class="text-start">
            <p>❌ ${message}</p>
            <div class="alert alert-warning mt-3">
              <p class="mb-1">El parqueadero <strong>NO</strong> ha sido reservado.</p>
              <p class="mb-0">Por favor intenta nuevamente o contacta a soporte.</p>
            </div>
          </div>
        `,
          confirmButtonText: "Entendido",
          confirmButtonColor: "#dc3545",
        });

        toast.error("Error al procesar el pago");
      }
    } catch (error) {
      console.error("❌ Error in reservation process:", error);

      Swal.fire({
        icon: "error",
        title: "Error en la reserva",
        html: `
        <div style="text-align: left;">
          <p>❌ ${error.message || "Error al procesar la reserva"}</p>
          ${
            error.response?.data?.error
              ? `<div class="alert alert-danger mt-2 small">
              <strong>Detalles:</strong> ${error.response.data.error}
            </div>`
              : ""
          }
        </div>
      `,
        confirmButtonText: "Entendido",
        confirmButtonColor: "#dc3545",
      });

      toast.error("Error al procesar la reserva");
    }
  };

  const pollPaymentStatus = async (reference) => {
    let attempts = 0;
    const maxAttempts = 15;
    const interval = 3000;

    console.log(`🔄 Polling para referencia: ${reference}`);

    while (attempts < maxAttempts) {
      attempts++;
      console.log(`🔍 Intento ${attempts}/${maxAttempts}`);

      try {
        // Usar tu paymentsAPI.check
        const response = await paymentsAPI.check(reference);
        console.log(`📊 Respuesta COMPLETA de check:`, response);

        // Parsear respuesta
        let statusId;
        let statusText;

        if (response.success && response.data) {
          console.log(`🔍 Estructura de data:`, response.data);

          // Según tu log: {status: 2, status_text: 'APPROVED'}
          statusId = response.data.status; // 2 (número)
          statusText = response.data.status_text; // 'APPROVED' (string)

          // También buscar en otros campos por si acaso
          if (!statusId) {
            statusId =
              response.data.Payment_Status_ID_FK || response.data.status_id;
          }

          if (!statusText) {
            statusText =
              response.data.status_text ||
              response.data.status_text ||
              response.data.estado;
          }
        }

        console.log(`📊 Status ID:`, statusId, `(type: ${typeof statusId})`);
        console.log(
          `📊 Status Text:`,
          statusText,
          `(type: ${typeof statusText})`
        );

        // Verificar por ID (2 = Completado/APPROVED)
        if (statusId === 2) {
          console.log("✅ Pago APROBADO (status: 2)");
          return {
            success: true,
            status: statusText || "approved",
            statusId: statusId,
            data: response.data,
          };
        }

        // Verificar por texto "APPROVED", "approved", "completed", "paid"
        if (statusText && typeof statusText === "string") {
          const statusTextLower = statusText.toLowerCase();

          if (
            statusTextLower === "approved" ||
            statusTextLower === "completed" ||
            statusTextLower === "paid" ||
            statusTextLower === "aprobado" ||
            statusTextLower === "completado"
          ) {
            console.log(`✅ Pago APROBADO (status_text: ${statusText})`);
            return {
              success: true,
              status: statusText,
              statusId: statusId,
              data: response.data,
            };
          }

          // Estados rechazados por texto
          if (
            statusTextLower === "rejected" ||
            statusTextLower === "failed" ||
            statusTextLower === "declined" ||
            statusTextLower === "rechazado" ||
            statusTextLower === "fallido"
          ) {
            console.log(`❌ Pago RECHAZADO (status_text: ${statusText})`);
            return {
              success: false,
              reason: "rejected",
              status: statusText,
              statusId: statusId,
              data: response.data,
            };
          }

          // Estados pendientes por texto
          if (
            statusTextLower === "pending" ||
            statusTextLower === "pendiente"
          ) {
            console.log(
              `⏳ Pago PENDIENTE (status_text: ${statusText}), continuando...`
            );
            await new Promise((resolve) => setTimeout(resolve, interval));
            continue;
          }
        }

        // Verificar por ID de rechazo (3, 4, 5)
        if (statusId === 3 || statusId === 4 || statusId === 5) {
          console.log(`❌ Pago RECHAZADO (status ID: ${statusId})`);
          return {
            success: false,
            reason: "rejected",
            status: statusId,
            statusId: statusId,
            data: response.data,
          };
        }

        // ID 1 = Pendiente
        if (statusId === 1) {
          console.log("⏳ Pago PENDIENTE (status ID: 1), continuando...");
          await new Promise((resolve) => setTimeout(resolve, interval));
          continue;
        }

        // Si statusId es undefined pero el pago existe, asumir pendiente
        if (statusId === undefined && response.success) {
          console.log(
            "❓ Estado undefined pero éxito en respuesta, continuando..."
          );
          await new Promise((resolve) => setTimeout(resolve, interval));
          continue;
        }

        // Si no reconocemos el estado
        console.log("❓ Estado no reconocido, continuando polling...");
        await new Promise((resolve) => setTimeout(resolve, interval));
      } catch (error) {
        console.error(`⚠️ Error en polling attempt ${attempts}:`, error);
        await new Promise((resolve) => setTimeout(resolve, interval));
      }
    }

    console.log("⏰ Timeout después de", maxAttempts, "intentos");
    return {
      success: false,
      reason: "timeout",
      attempts: maxAttempts,
    };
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
