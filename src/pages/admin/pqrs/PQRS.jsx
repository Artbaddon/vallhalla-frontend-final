import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { pqrsAPI, pqrsCategoriesAPI } from "../../../services/api";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import PQRSModal from "./PQRSModal";
import "./PQRS.css";
import useFeatureAccess from "../../../hooks/useFeatureAccess";
import { useAuth } from "../../../contexts/AuthContext";

const STATUS_LABELS = {
  1: "Pendiente",
  2: "En proceso",
  3: "Resuelto",
  4: "Cerrado",
};

const STATUS_BADGES = {
  1: "badge bg-warning",
  2: "badge bg-primary",
  3: "badge bg-success",
  4: "badge bg-secondary",
};

// Normalise the backend payload because different endpoints return slightly different status fields
const getNormalizedStatus = (pqrs) => {
  if (!pqrs) {
    return { id: undefined, label: "Sin estado" };
  }

  const possibleIds = [
    pqrs.current_status_id,
    pqrs.status_id,
    pqrs.statusId,
    pqrs.PQRS_status_FK_ID,
    pqrs.PQRS_status_id,
    pqrs.status_fk_id,
    pqrs.current_status?.id,
    pqrs.current_status?.status_id,
    pqrs.status?.id,
    pqrs.status?.status_id,
  ];

  const id = possibleIds
    .map((value) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : undefined;
    })
    .find((value) => value !== undefined);

  const label =
    pqrs.current_status_name ||
    pqrs.status_name ||
    pqrs.current_status?.name ||
    pqrs.current_status?.status_name ||
    pqrs.status?.name ||
    pqrs.status?.status_name ||
    (id ? STATUS_LABELS[id] : undefined);

  return {
    id,
    label: label || "Sin estado",
  };
};

const getStatusDisplay = (pqrs) => {
  const status = getNormalizedStatus(pqrs);
  const badgeClass = STATUS_BADGES[status.id] || "badge bg-light";

  return {
    ...status,
    badgeClass,
  };
};

const PQRS = () => {
  const { can: pqrsCan, roleKey } = useFeatureAccess("pqrs");
  const { user } = useAuth();
  const canView = pqrsCan.canView;
  const isAdminRole = roleKey === "ADMIN";
  const isOwnerRole = roleKey === "OWNER";
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState("create"); // 'create', 'edit', 'view'
  const [selectedPQRS, setSelectedPQRS] = useState(null);

  // Fetch PQRS data - use different endpoint based on role
  const {
    data: pqrsResponse,
    isLoading,
    error,
  } = useQuery(
    ["pqrs", user?.Owner_id, user?.userId],
    async () => {
      // If owner role, fetch only their PQRS
      if (isOwnerRole && !isAdminRole) {
        // IMPORTANT: Use Owner_id from token, NOT userId
        const ownerId = user?.Owner_id || user?.ownerId;
        console.log("🔍 Fetching PQRS for owner ID:", ownerId);
        console.log("🔍 User object:", {
          userId: user?.userId,
          Owner_id: user?.Owner_id,
        });

        if (!ownerId) {
          console.error("❌ Owner ID not found in user object:", user);
          throw new Error("Owner ID not found in token");
        }

        const response = await pqrsAPI.getByOwner(ownerId);
        console.log("✅ PQRS response for owner:", response);
        return response;
      }

      // If admin, fetch all PQRS
      console.log("👑 Fetching all PQRS (admin)");
      return await pqrsAPI.getAll();
    },
    {
      enabled: Boolean(canView && (isAdminRole || (isOwnerRole && user?.Owner_id))),
      onSuccess: (response) => {
        console.log("📋 PQRS data received:", response?.data);
      },
      onError: (err) => {
        console.error("❌ Error fetching PQRS:", err);
        console.error("❌ Error details:", err.response?.data);
      },
    }
  );

  // Fetch categories
  const { data: categoriesResponse } = useQuery(
    "pqrsCategories",
    async () => {
      const response = await pqrsCategoriesAPI.getAll();
      return response;
    },
    {
      enabled: canView,
    }
  );

  // Extract data from responses
  const pqrsData = pqrsResponse?.data || pqrsResponse?.pqrs || pqrsResponse || [];
  const pqrsList = Array.isArray(pqrsData) ? pqrsData : [];

  const categoriesData =
    categoriesResponse?.categories ||
    categoriesResponse?.data ||
    categoriesResponse ||
    [];
  const categories = Array.isArray(categoriesData) ? categoriesData : [];

  // Delete mutation
  const deleteMutation = useMutation((id) => pqrsAPI.delete(id), {
    onSuccess: () => {
      queryClient.invalidateQueries("pqrs");
      toast.success("PQRS eliminado exitosamente");
    },
    onError: (error) => {
      console.error("Error deleting PQRS:", error);
      toast.error("Error al eliminar PQRS: " + error.message);
    },
  });

  const handleCreate = () => {
    setSelectedPQRS(null);
    setModalMode("create");
    setShowModal(true);
  };

  const handleEdit = (pqrs) => {
    // Only admin can edit, owner can only view their own
    if (!isAdminRole) {
      toast.error("Solo los administradores pueden editar PQRS");
      return;
    }
    setSelectedPQRS(pqrs);
    setModalMode("edit");
    setShowModal(true);
  };

  const handleView = (pqrs) => {
    setSelectedPQRS(pqrs);
    setModalMode("view");
    setShowModal(true);
  };

  const handleDelete = async (pqrs) => {
    // Only admin can delete
    if (!isAdminRole) {
      toast.error("Solo los administradores pueden eliminar PQRS");
      return;
    }

    const result = await Swal.fire({
      title: "¿Está seguro?",
      text: `¿Desea eliminar el PQRS "${pqrs.PQRS_subject}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      cancelButtonColor: "#6c757d",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
    });

    if (result.isConfirmed) {
      deleteMutation.mutate(pqrs.PQRS_id);
    }
  };

  // Update status mutation
  const updateStatusMutation = useMutation(
    ({ id, data }) => pqrsAPI.updateStatus(id, data),
    {
      onSuccess: () => {
        queryClient.invalidateQueries("pqrs");
        toast.success("Estado actualizado exitosamente");
      },
      onError: (error) => {
        console.error("Error updating status:", error);
        toast.error("Error al actualizar estado: " + error.message);
      },
    }
  );

  const handleUpdateStatus = (pqrs) => {
    // Only admin can update status
    if (!isAdminRole) {
      toast.error("Solo los administradores pueden actualizar el estado");
      return;
    }

    const currentStatus = getStatusDisplay(pqrs);

    // Create options for the select dropdown
    const selectOptions = Object.entries(STATUS_LABELS)
      .map(
        ([value, label]) =>
          `<option value="${value}" ${
            currentStatus.id === Number(value) ? "selected" : ""
          }>${label}</option>`
      )
      .join("");

    Swal.fire({
      title: "Actualizar Estado del PQRS",
      html: `
        <div class="mb-3">
          <label for="status-select" class="form-label">Nuevo Estado:</label>
          <select id="status-select" class="form-select">
            ${selectOptions}
          </select>
        </div>
        <div class="mb-3">
          <label for="admin-response" class="form-label">Respuesta del Administrador:</label>
          <textarea id="admin-response" class="form-control" rows="3" placeholder="Ingrese una respuesta o comentario...">${pqrs.admin_response || ""}</textarea>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: "Actualizar",
      cancelButtonText: "Cancelar",
      showLoaderOnConfirm: true,
      preConfirm: async () => {
        const statusId = document.getElementById("status-select").value;
        const adminResponse = document.getElementById("admin-response").value;

        if (!statusId) {
          Swal.showValidationMessage("Por favor seleccione un estado");
          return false;
        }

        try {
          await updateStatusMutation.mutateAsync({
            id: pqrs.PQRS_id,
            data: {
              status_id: parseInt(statusId),
              admin_response: adminResponse || "",
            },
          });
        } catch (error) {
          Swal.showValidationMessage(`Error: ${error.message}`);
        }
      },
    });
  };

  const handleModalClose = () => {
    setShowModal(false);
    setSelectedPQRS(null);
  };

  const handleModalSave = async () => {
    setShowModal(false);
    queryClient.invalidateQueries("pqrs");
  };

  // Filter PQRS by status and category
  const getFilteredPQRS = () => {
    return pqrsList.filter((pqrs) => {
      const { id: normalizedStatusId } = getStatusDisplay(pqrs);

      const statusMatch =
        statusFilter === "all" ||
        (normalizedStatusId &&
          normalizedStatusId.toString() === statusFilter);

      const categoryMatch =
        categoryFilter === "all" ||
        (pqrs.PQRS_category_FK_ID &&
          pqrs.PQRS_category_FK_ID.toString() === categoryFilter);

      return statusMatch && categoryMatch;
    });
  };

  // Get category name
  const getCategoryName = (categoryId) => {
    const category = categories.find(
      (cat) => cat.id === categoryId || cat.PQRS_category_id === categoryId
    );
    return category
      ? category.name || category.PQRS_category_name
      : "Sin categoría";
  };

  // Check if PQRS has attachments
  const hasAttachments = (pqrs) => {
    return pqrs.PQRS_file && pqrs.PQRS_file.trim().length > 0;
  };

  // Get attachment count
  const getAttachmentCount = (pqrs) => {
    if (!pqrs.PQRS_file) return 0;
    return pqrs.PQRS_file.split(",").filter((file) => file.trim().length > 0)
      .length;
  };

  if (isLoading) {
    return (
      <div className="container-fluid p-4">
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
      <div className="container-fluid p-4">
        <div className="alert alert-danger" role="alert">
          {error.message || "Error al cargar los datos"}
          <button
            className="btn btn-outline-danger ms-2"
            onClick={() => queryClient.invalidateQueries("pqrs")}
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const filteredPQRS = getFilteredPQRS();

  return (
    <div className="container-fluid p-4">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h2>{isAdminRole ? "Gestión de PQRS" : "Mis PQRS"}</h2>
          <p className="text-muted mb-0">
            {isAdminRole
              ? "Administra todas las Peticiones, Quejas, Reclamos y Sugerencias"
              : "Crea y consulta tus Peticiones, Quejas, Reclamos y Sugerencias"}
          </p>
        </div>
        {/* Only owners can create PQRS */}
        {isOwnerRole && (
          <button className="btn btn-primary" onClick={handleCreate}>
            <i className="bi bi-plus me-2"></i>
            Crear PQRS
          </button>
        )}
      </div>

      <div className="card">
        <div className="card-header bg-white">
          <div className="row">
            <div className="col-md-6">
              <div className="input-group">
                <span className="input-group-text">
                  <i className="bi bi-funnel me-1"></i>
                  Estado
                </span>
                <select
                  className="form-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">Todos los estados</option>
                  <option value="1">Pendiente</option>
                  <option value="2">En proceso</option>
                  <option value="3">Resuelto</option>
                  <option value="4">Cerrado</option>
                </select>
              </div>
            </div>
            <div className="col-md-6">
              <div className="input-group">
                <span className="input-group-text">
                  <i className="bi bi-tag me-1"></i>
                  Categoría
                </span>
                <select
                  className="form-select"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="all">Todas las categorías</option>
                  {categories.map((category) => (
                    <option
                      key={category.id || category.PQRS_category_id}
                      value={(
                        category.id || category.PQRS_category_id
                      ).toString()}
                    >
                      {category.name || category.PQRS_category_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="table-responsive">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Asunto</th>
                  <th>Categoría</th>
                  <th>Propietario</th>
                  <th>Estado</th>
                  <th>Prioridad</th>
                  <th>Archivos</th>
                  <th>Fecha</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredPQRS.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="text-center py-4">
                      <div className="text-center">
                        <i className="bi bi-inbox display-4 text-muted"></i>
                        <p className="text-muted mt-2">
                          {statusFilter !== "all" || categoryFilter !== "all"
                            ? "No hay PQRS que coincidan con los filtros seleccionados"
                            : isOwnerRole && !isAdminRole
                            ? "No has creado ningún PQRS aún. ¡Crea tu primer PQRS usando el botón de arriba!"
                            : "No hay PQRS registrados"}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredPQRS.map((pqrs) => {
                    const statusDisplay = getStatusDisplay(pqrs);

                    return (
                      <tr key={pqrs.PQRS_id}>
                        <td>
                          <span className="fw-bold">{pqrs.PQRS_id}</span>
                        </td>
                        <td>
                          <div
                            className="text-truncate"
                            style={{ maxWidth: "200px" }}
                            title={pqrs.PQRS_subject}
                          >
                            {pqrs.PQRS_subject}
                          </div>
                        </td>
                        <td>
                          <span className="badge bg-secondary">
                            {pqrs.PQRS_category_name ||
                              getCategoryName(pqrs.PQRS_category_FK_ID)}
                          </span>
                        </td>
                        <td>{pqrs.owner_name || `ID: ${pqrs.Owner_FK_ID}`}</td>
                        <td>
                          <span className={statusDisplay.badgeClass}>
                            {statusDisplay.label}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              pqrs.PQRS_priority === "HIGH"
                                ? "bg-danger"
                                : pqrs.PQRS_priority === "MEDIUM"
                                ? "bg-warning"
                                : "bg-info"
                            }`}
                          >
                            {pqrs.PQRS_priority}
                          </span>
                        </td>
                        <td>
                          {hasAttachments(pqrs) ? (
                            <span
                              className="text-success"
                              title={`${getAttachmentCount(
                                pqrs
                              )} archivo(s) adjunto(s)`}
                            >
                              <i className="bi bi-paperclip me-1"></i>
                              {getAttachmentCount(pqrs)}
                            </span>
                          ) : (
                            <span className="text-muted">
                              <i className="bi bi-dash"></i>
                            </span>
                          )}
                        </td>
                        <td>
                          <small className="text-muted">
                            {new Date(pqrs.PQRS_createdAt).toLocaleDateString()}
                          </small>
                        </td>
                        <td>
                          <div className="btn-group">
                            {/* View button - both roles can view */}
                            <button
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => handleView(pqrs)}
                              title="Ver detalles"
                            >
                              <i className="bi bi-eye"></i>
                            </button>

                            {/* Admin-only actions */}
                            {isAdminRole && (
                              <>
                                <button
                                  className="btn btn-sm btn-outline-success"
                                  onClick={() => handleUpdateStatus(pqrs)}
                                  title="Responder / Actualizar estado"
                                >
                                  <i className="bi bi-reply me-1"></i>
                                  Responder
                                </button>
                                <button
                                  className="btn btn-sm btn-outline-warning"
                                  onClick={() => handleEdit(pqrs)}
                                  title="Editar"
                                >
                                  <i className="bi bi-pencil"></i>
                                </button>
                                <button
                                  className="btn btn-sm btn-outline-danger"
                                  onClick={() => handleDelete(pqrs)}
                                  title="Eliminar"
                                >
                                  <i className="bi bi-trash"></i>
                                </button>
                              </>
                            )}

                            {/* Owner can see status update button but disabled if not admin */}
                            {isOwnerRole && !isAdminRole && (
                              <button
                                className="btn btn-sm btn-outline-secondary"
                                disabled
                                title="Solo el administrador puede responder"
                              >
                                <i className="bi bi-clock-history me-1"></i>
                                En proceso
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <PQRSModal
          show={showModal}
          mode={modalMode}
          pqrs={selectedPQRS}
          categories={categories}
          onClose={handleModalClose}
          onSave={handleModalSave}
        />
      )}
    </div>
  );
};

export default PQRS;
