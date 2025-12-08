import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { ownersAPI, towersAPI, apartmentsAPI } from "../../../services/api";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import OwnerModal from "./OwnerModal";
import "./Owners.css";
import useArrayQuery from "../../../hooks/useArrayQuery";


// Safely extract a human-friendly message from server errors
const extractErrorMessage = (err) => {
  if (!err) return 'Error desconocido';
  const data = err.response?.data;
  // If backend sent a simple string
  if (typeof data === 'string') return data;
  // If backend sent an object with message or error fields
  if (data && typeof data === 'object') {
    if (typeof data.message === 'string' && data.message.trim()) return data.message;
    if (typeof data.error === 'string' && data.error.trim()) return data.error;
    try {
      return JSON.stringify(data);
    } catch (e) {
      console.error("Error stringifying error data:", e);

      // fallback
      return String(data);
    }
  }
  // Fallbacks
  return err.message || String(err);
};

const Owners = () => {
  const [showModal, setShowModal] = useState(false);
  const [editingOwner, setEditingOwner] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const queryClient = useQueryClient();

  const towersQuery = useArrayQuery({
    queryKey: ["owners", "towers"],
    queryFn: towersAPI.getAll,
    dataKey: "data",
    resourceLabel: { plural: "torres" },
  });

  const apartmentsQuery = useArrayQuery({
    queryKey: ["owners", "apartments"],
    queryFn: apartmentsAPI.getAll,
    dataKey: "apartments",
    resourceLabel: { plural: "apartamentos" },
  });


  // Fetch raw owners data (backend format)
  const {
    data: ownersRaw = [],
    isLoading,
    error,
  } = useQuery("owners", ownersAPI.getDetails, {
    onSuccess: (owners) => {
      console.log("Owners data received (raw):", owners);
    },
    onError: (err) => {
      console.error("Error fetching owners:", err);
    },
  });

  // Mapea el array crudo a un formato limpio y consistente para frontend
  const owners = useMemo(() => {
    const seen = new Set();

    return ownersRaw.reduce((acc, owner) => {
      const rawFirst = owner.Owner_first_name || owner.first_name || "";
      const rawLast = owner.Owner_last_name || owner.last_name || "";
      const normalizedFullName = (owner.Profile_fullName || "").trim();

      let derivedFirst = "";
      let derivedLast = "";

      if (normalizedFullName) {
        const parts = normalizedFullName.split(/\s+/);
        derivedFirst = parts.shift() || "";
        derivedLast = parts.join(" ");
      }

      const firstName = (rawFirst || derivedFirst).trim();
      const lastName = (rawLast || derivedLast).trim();
      const fullName = normalizedFullName || [firstName, lastName].filter(Boolean).join(" ");

      const towerId =
        owner.Tower_FK_ID ?? owner.tower_id ?? owner.Tower_id ?? null;
      const towerName = owner.Tower_name || owner.tower_name || owner.tower || "";
      const apartmentId =
        owner.Apartment_FK_ID ?? owner.apartment_id ?? owner.Apartment_id ?? null;
      const apartmentNumber =
        owner.Apartment_number || owner.apartment_number || owner.apartment || "";

      const normalizedOwner = {
        id: owner.Owner_id,
        userId: owner.User_FK_ID,
        isTenant: Boolean(owner.Owner_is_tenant),
        birthDate: owner.Owner_birth_date,
        createdAt: owner.Owner_createdAt,
        updatedAt: owner.Owner_updatedAt,
        username: owner.Users_name,
        userStatusId: owner.User_status_FK_ID,
        userStatusName: owner.User_status_name,
        roleId: owner.Role_FK_ID ?? owner.role_id ?? null,
        fullName,
        firstName,
        lastName,
        email:
          owner.Users_email ||
          owner.Owner_email ||
          owner.email ||
          owner.Profile_email ||
          "",
        phone:
          owner.Profile_telephone_number ||
          owner.Owner_phone ||
          owner.phone ||
          "",
        documentType: owner.Profile_document_type || "",
        documentNumber: owner.Profile_document_number || "",
        tower: towerName,
        towerId,
        apartment: apartmentNumber,
        apartmentId,
      };
      const uniqueKey =
        owner.Owner_id ??
        owner.User_FK_ID ??
        owner.Users_email ??
        owner.Profile_document_number ??
        `${normalizedOwner.firstName}-${normalizedOwner.lastName}`;

      // Skip duplicated rows originating from backend joins
      if (seen.has(uniqueKey)) {
        return acc;
      }

      seen.add(uniqueKey);
      acc.push(normalizedOwner);
      return acc;
    }, []);
  }, [ownersRaw]);

  const towers = useMemo(() => {
    return (towersQuery.items || [])
      .map((tower) => {
        const id = tower.Tower_id ?? tower.id ?? null;
        const name = tower.Tower_name ?? tower.name ?? "";
        if (!name) return null;
        const value = id != null ? String(id) : name;
        return { id, name, value };
      })
      .filter(Boolean);
  }, [towersQuery.items]);

  const apartments = useMemo(() => {
    return (apartmentsQuery.items || [])
      .map((apartment) => {
        const id = apartment.Apartment_id ?? apartment.id ?? null;
        const number = apartment.Apartment_number ?? apartment.number ?? "";
        if (!number) return null;
        const towerId =
          apartment.Tower_FK_ID ??
          apartment.tower_id ??
          apartment.Tower_id ??
          null;
        const towerName = apartment.Tower_name ?? apartment.towerName ?? "";
        const value = id != null ? String(id) : String(number);
        const towerValue = towerId != null ? String(towerId) : towerName;
        return {
          id,
          number,
          value,
          towerId,
          towerName,
          towerValue,
        };
      })
      .filter(Boolean);
  }, [apartmentsQuery.items]);

  const isReferenceLoading =
    towersQuery.isLoading ||
    apartmentsQuery.isLoading ||
    towersQuery.isFetching ||
    apartmentsQuery.isFetching;

 
  


  // Filtra sobre el array ya mapeado
  const filteredOwners = useMemo(() => {
    if (!searchTerm) return owners;
    return owners.filter((owner) => {
      const fullName = owner.fullName.toLowerCase();
      const firstName = owner.firstName.toLowerCase();
      const lastName = owner.lastName.toLowerCase();
      const email = owner.email.toLowerCase();
      const documentNumber = owner.documentNumber;

      const term = searchTerm.toLowerCase();
      return (
        fullName.includes(term) ||
        firstName.includes(term) ||
        lastName.includes(term) ||
        email.includes(term) ||
        documentNumber.includes(term)
      );
    });
  }, [owners, searchTerm]);

  const handleCreate = () => {
    setEditingOwner(null);
    setShowModal(true);
  };

  // Al editar pasamos el objeto ya mapeado
  const handleEdit = (owner) => {
    setEditingOwner(owner);
    setShowModal(true);
  };

  const handleDelete = (owner) => {
    Swal.fire({
      title: "¿Está seguro?",
      text: "Esta acción no se puede deshacer",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      cancelButtonColor: "#6c757d",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
    }).then((result) => {
      if (result.isConfirmed) {
        deleteMutation.mutate(owner.id); // usar id mapeado
      }
    });
  };

  const handleView = async (owner) => {
  

    try {
      const apartmentId = owner.apartmentId;
      let apartmentNumber = owner.apartment;
      let towerName = owner.tower;

      if (apartmentId) {
        const apartmentResponse = await apartmentsAPI.getById(apartmentId);
        const apartmentData = apartmentResponse?.apartment ?? apartmentResponse ?? {};

        apartmentNumber =
          apartmentNumber ||
          apartmentData.Apartment_number ||
          apartmentData.apartment_number ||
          "";

        towerName =
          towerName ||
          apartmentData.Tower_name ||
          apartmentData.tower_name ||
          "";
      }

      Swal.close();

      Swal.fire({
        title: "Detalles del Propietario",
        html: `
        <div class="text-start">
          <p><strong>Nombre completo:</strong> ${
            owner.fullName || `${owner.firstName} ${owner.lastName}`
          }</p>
          <p><strong>Documento:</strong> ${owner.documentType} ${
            owner.documentNumber
          }</p>
          <p><strong>Fecha de Nacimiento:</strong> ${
            owner.birthDate ? new Date(owner.birthDate).toLocaleDateString() : ""
          }</p>
          <p><strong>Email:</strong> ${owner.email}</p>
          <p><strong>Teléfono:</strong> ${owner.phone}</p>
          <p><strong>Es inquilino:</strong> ${owner.isTenant ? "Sí" : "No"}</p>
          <p><strong>Torre:</strong> ${towerName || "Sin asignar"}</p>
          <p><strong>Apartamento:</strong> ${apartmentNumber || "Sin asignar"}</p>
        </div>
      `,
        confirmButtonText: "Cerrar",
      });
    } catch (err) {
      console.error("Error al obtener detalles del propietario:", err);
      Swal.close();
      Swal.fire({
        icon: "error",
        title: "No se pudieron cargar los detalles",
        text: extractErrorMessage(err),
      });
    }
  };

  // Mutations (igual que antes)
  const createMutation = useMutation(ownersAPI.create, {
    onSuccess: () => {
      queryClient.invalidateQueries("owners");
      toast.success("Propietario creado exitosamente");
      setShowModal(false);
    },
    onError: (error) => {
      // Log full response when available for easier debugging
      console.error("Create Owner Error:", error, error.response?.data);
      toast.error(extractErrorMessage(error));
    },
  });

  const updateMutation = useMutation(
    ({ id, data }) => ownersAPI.update(id, data),
    {
      onSuccess: () => {
        queryClient.invalidateQueries("owners");
        toast.success("Propietario actualizado exitosamente");
        setShowModal(false);
        setEditingOwner(null);
      },
      onError: (error) => {
        console.error("Update Owner Error:", error, error.response?.data);
        toast.error(extractErrorMessage(error));
      },
    }
  );

  const deleteMutation = useMutation(ownersAPI.delete, {
    onSuccess: () => {
      queryClient.invalidateQueries("owners");
      toast.success("Propietario eliminado exitosamente");
    },
    onError: (error) => {
      console.error("Delete Owner Error:", error, error.response?.data);
      toast.error(extractErrorMessage(error));
    },
  });

  const handleSubmit = (formData) => {
    if (editingOwner) {
      updateMutation.mutate({ id: editingOwner.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  if (error) {
    return (
      <div className="alert alert-danger" role="alert">
        Error al cargar los propietarios: {error.message}
      </div>
    );
  }

  return (
    <div className="owners-page">
      <div className="page-header">
        <div className="header-content">
          <h1>Gestión de Propietarios</h1>
          <p className="text-muted">
            Administre la información de los propietarios del conjunto
          </p>
        </div>
        <button
          className="btn btn-outline-primary"
          onClick={handleCreate}
          disabled={isLoading}
        >
          <i className="bi bi-plus-lg"></i> Añadir Propietario
        </button>
      </div>

      {/* Search and Filters */}
      <div className="search-section">
        <div className="input-group">
          <span className="input-group-text">
            <i className="bi bi-search"></i>
          </span>
          <input
            type="text"
            className="form-control"
            placeholder="Buscar propietarios..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* Owners Table */}
      <div className="table-container">
        <div className="table-header">
          <h3>Lista de Propietarios</h3>
          <span className="badge bg-primary">
            {filteredOwners.length} propietarios
          </span>
        </div>

        {isLoading ? (
          <div className="loading-container">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Cargando...</span>
            </div>
            <p>Cargando propietarios...</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Nombre completo</th>
                  <th>Email</th>
                  <th>Documento</th>
                  <th>Teléfono</th>
                  <th>Inquilino</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredOwners.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center text-muted py-4">
                      {searchTerm
                        ? "No se encontraron propietarios con ese criterio"
                        : "No hay propietarios registrados"}
                    </td>
                  </tr>
                ) : (
                  filteredOwners.map((owner) => (
                    <tr key={owner.id}>
                      <td>
                        {owner.fullName ||
                          `${owner.firstName} ${owner.lastName}`}
                      </td>
                      <td>{owner.email}</td>
                      <td>
                        {owner.documentType} {owner.documentNumber}
                      </td>
                      <td>{owner.phone}</td>
                      <td>
                        <span
                          className={`badge ${
                            owner.isTenant ? "bg-success" : "bg-secondary"
                          }`}
                        >
                          {owner.isTenant ? "Sí" : "No"}
                        </span>
                      </td>
                      <td>
                        <div className="btn-group" role="group">
                          <button
                            type="button"
                            className="btn btn-outline-primary btn-sm"
                            onClick={() => handleView(owner)}
                            title="Ver detalles"
                          >
                            <i className="bi bi-eye"></i>
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm"
                            onClick={() => handleEdit(owner)}
                            title="Editar"
                          >
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm"
                            onClick={() => handleDelete(owner)}
                            title="Eliminar"
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Owner Modal */}
      <OwnerModal
        show={showModal}
        onHide={() => {
          setShowModal(false);
          setEditingOwner(null);
        }}
        onSubmit={handleSubmit}
        owner={editingOwner}
        isLoading={createMutation.isLoading || updateMutation.isLoading}
        towers={towers}
        apartments={apartments}
        referenceLoading={isReferenceLoading}
    
      />
    </div>
  );
};

export default Owners;