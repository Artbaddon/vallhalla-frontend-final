import React, { useState, useEffect, useMemo } from "react";

const resolveOwnerIdentifier = (owner = {}) =>
  owner.User_FK_ID ??
  owner.user_id ??
  owner.User_id ??
  owner.Owner_id ??
  owner.id ??
  owner.owner_id ??
  owner.Users_id;

const buildOwnerDisplayName = (owner = {}) => {
  const ownerId = owner.Owner_id ?? owner.id ?? owner.owner_id;
  const firstName = owner.Owner_first_name ?? owner.first_name ?? owner.firstName ?? '';
  const lastName = owner.Owner_last_name ?? owner.last_name ?? owner.lastName ?? '';
  const fullName = owner.Profile_fullName ?? owner.fullName ?? `${firstName} ${lastName}`.trim();
  const userName = owner.Users_name ?? owner.username ?? owner.name ?? '';
  const email = owner.Users_email ?? owner.email ?? owner.Owner_email ?? '';
  const baseDisplay = fullName || userName || email || (ownerId ? `Propietario ${ownerId}` : 'Propietario');
  return email && fullName ? `${baseDisplay} (${email})` : baseDisplay;
};

const ParkingModal = ({ 
  show, 
  onClose, 
  onSubmit, 
  parking, 
  mode = 'create',
  isLoading, 
  owners = [],
  vehicleTypes = []
}) => {
  const [formData, setFormData] = useState({
    number: "",
    type_id: "1", // Parking type ID (Resident, Visitor, etc.)
    status_id: "1", // Status ID (Available, Occupied, etc.)
    vehicle_type_id: "", // Optional vehicle type
    user_id: "" // Optional owner assignment
  });

  // Debug to see what we're getting
  useEffect(() => {
    if (import.meta.env.DEV && show) {
      console.log('🔍 ParkingModal props:', { parking, mode, owners, vehicleTypes });
    }
  }, [show, parking, mode, owners, vehicleTypes]);

  // Reset form when modal opens/closes or when editing a different parking
  useEffect(() => {
    if (show) {
      if (parking && mode === 'edit') {
        // Editing existing parking - map from database fields
        setFormData({
          number: parking.Parking_number || "",
          type_id: String(parking.Parking_type_ID_FK || "1"),
          status_id: String(parking.Parking_status_ID_FK || "1"),
          vehicle_type_id: String(parking.Vehicle_type_ID_FK || ""),
          user_id: String(parking.User_ID_FK || "")
        });
      } else {
        // Creating new parking
        setFormData({
          number: "",
          type_id: "1",
          status_id: "1",
          vehicle_type_id: "",
          user_id: ""
        });
      }
    }
  }, [show, parking, mode]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    // Build payload with proper types
    const payload = {
      number: formData.number,
      type_id: parseInt(formData.type_id, 10) || null,
      status_id: parseInt(formData.status_id, 10) || null,
      vehicle_type_id: formData.vehicle_type_id ? parseInt(formData.vehicle_type_id, 10) : null,
      user_id: formData.user_id ? parseInt(formData.user_id, 10) : null
    };

    // Remove null values except user_id (which can be null for unassigned)
    const cleanPayload = Object.entries(payload).reduce((acc, [key, value]) => {
      if (value !== null || key === 'user_id' || key === 'vehicle_type_id') {
        acc[key] = value;
      }
      return acc;
    }, {});

    if (import.meta.env.DEV) {
      console.log('🔍 Submitting parking payload:', cleanPayload);
    }

    onSubmit(cleanPayload);
  };

  if (!show) return null;

  // Hardcoded parking types (could be fetched from API if needed)
  // Hardcoded parking types (could be fetched from API if needed)
  const PARKING_TYPES = [
    { id: 1, name: 'Residente' },
    { id: 2, name: 'Visitante' },
    { id: 3, name: 'Discapacitado' },
    { id: 4, name: 'Motocicleta' },
    { id: 5, name: 'Carga' }
  ];

  // Hardcoded parking statuses
  const PARKING_STATUSES = [
    { id: 1, name: 'Disponible' },
    { id: 2, name: 'Ocupado' },
    { id: 3, name: 'Reservado' },
    { id: 4, name: 'Mantenimiento' },
    { id: 5, name: 'Visitante' }
  ];

  const isViewMode = mode === 'view';

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const uniqueOwners = useMemo(() => {
    const seen = new Set();
    return owners.filter((owner) => {
      const identifier = resolveOwnerIdentifier(owner);
      if (identifier == null) {
        return false;
      }
      const key = String(identifier);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }, [owners]);

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-container" style={{ maxWidth: '600px' }}>
        <div className="modal-header">
          <h2>{mode === 'edit' ? 'Editar Parqueadero' : mode === 'view' ? 'Ver Parqueadero' : 'Nuevo Parqueadero'}</h2>
          <button type="button" className="btn-close text-primary" onClick={onClose} disabled={isLoading}>
           
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {/* Number Field */}
            <div className="mb-3">
              <label htmlFor="number" className="form-label">
                Número de Parqueadero <span className="text-danger">*</span>
              </label>
              {isViewMode ? (
                <div className="form-control-plaintext border rounded px-3 py-2 bg-light">
                  {parking?.Parking_number || formData.number || 'Sin número asignado'}
                </div>
              ) : (
                <input
                  type="text"
                  className="form-control"
                  id="number"
                  name="number"
                  value={formData.number}
                  onChange={handleChange}
                  placeholder="Ej: A-101, B-205, S1-24"
                  required
                />
              )}
            </div>

            <div className="row">
              {/* Type Field */}
              <div className="col-md-6">
                <div className="mb-3">
                  <label htmlFor="type_id" className="form-label">
                    Tipo <span className="text-danger">*</span>
                  </label>
                  {isViewMode ? (
                    <div className="form-control-plaintext border rounded px-3 py-2 bg-light">
                      {parking?.Parking_type_name || PARKING_TYPES.find((type) => String(type.id) === String(formData.type_id))?.name || 'Sin tipo definido'}
                    </div>
                  ) : (
                    <select
                      className="form-select"
                      id="type_id"
                      name="type_id"
                      value={formData.type_id}
                      onChange={handleChange}
                      required
                    >
                      {PARKING_TYPES.map((type, index) => (
                        <option key={`parking-type-${type.id ?? index}`} value={type.id}>
                          {type.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Status Field */}
              <div className="col-md-6">
                <div className="mb-3">
                  <label htmlFor="status_id" className="form-label">
                    Estado <span className="text-danger">*</span>
                  </label>
                  {isViewMode ? (
                    <div className="form-control-plaintext border rounded px-3 py-2 bg-light">
                      {parking?.Parking_status_name || PARKING_STATUSES.find((status) => String(status.id) === String(formData.status_id))?.name || 'Sin estado definido'}
                    </div>
                  ) : (
                    <select
                      className="form-select"
                      id="status_id"
                      name="status_id"
                      value={formData.status_id}
                      onChange={handleChange}
                      required
                    >
                      {PARKING_STATUSES.map((status, index) => (
                        <option key={`parking-status-${status.id ?? index}`} value={status.id}>
                          {status.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </div>

            {/* Vehicle Type Field */}
            <div className="mb-3">
              <label htmlFor="vehicle_type_id" className="form-label">
                Tipo de Vehículo (Opcional)
              </label>
              {isViewMode ? (
                <div className="form-control-plaintext border rounded px-3 py-2 bg-light">
                  {(() => {
                    if (parking?.Vehicle_type_name) {
                      return parking.Vehicle_type_name;
                    }
                    const match = vehicleTypes.find((vType) => {
                      const id = vType.Vehicle_type_id ?? vType.id;
                      return id != null && String(id) === String(formData.vehicle_type_id);
                    });
                    if (match) {
                      return match.Vehicle_type_name ?? match.name ?? `Tipo ${match.Vehicle_type_id ?? match.id}`;
                    }
                    return 'Sin especificar';
                  })()}
                </div>
              ) : (
                <select
                  className="form-select"
                  id="vehicle_type_id"
                  name="vehicle_type_id"
                  value={formData.vehicle_type_id}
                  onChange={handleChange}
                >
                  <option value="">Sin especificar</option>
                  {vehicleTypes.map((vType, index) => {
                    const id = vType.Vehicle_type_id ?? vType.id;
                    const optionValue = id != null ? String(id) : `unknown-${index}`;
                    const name = vType.Vehicle_type_name ?? vType.name ?? `Tipo ${id}`;
                    return (
                      <option key={`vehicle-type-${optionValue}`} value={optionValue}>
                        {name}
                      </option>
                    );
                  })}
                </select>
              )}
            </div>

            {/* Owner Assignment Field */}
            <div className="mb-3">
              <label htmlFor="user_id" className="form-label">
                Propietario Asignado (Opcional)
              </label>
              {isViewMode ? (
                <div className="form-control-plaintext border rounded px-3 py-2 bg-light">
                  {(() => {
                    if (parking?.Users_name) {
                      return parking.Users_name;
                    }
                    const matchedOwner = uniqueOwners.find((owner) => {
                      const optionValue = resolveOwnerIdentifier(owner);
                      return optionValue != null && String(optionValue) === String(formData.user_id);
                    });
                    return matchedOwner ? buildOwnerDisplayName(matchedOwner) : 'Sin asignar';
                  })()}
                </div>
              ) : (
                <>
                  <select
                    className="form-select"
                    id="user_id"
                    name="user_id"
                    value={formData.user_id}
                    onChange={handleChange}
                  >
                    <option value="">Sin asignar</option>
                    {uniqueOwners.map((owner, index) => {
                      const optionValue = resolveOwnerIdentifier(owner);
                      if (optionValue == null) {
                        return null;
                      }
                      
                      return (
                        <option key={`owner-${optionValue}-${index}`} value={optionValue}>
                          {buildOwnerDisplayName(owner)}
                        </option>
                      );
                    })}
                  </select>
                  <small className="form-text text-muted">
                    Seleccione un propietario para asignar este parqueadero
                  </small>
                </>
              )}
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isLoading}
            >
              {isViewMode ? 'Cerrar' : 'Cancelar'}
            </button>
            {!isViewMode && (
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                    {mode === 'edit' ? 'Actualizando...' : 'Creando...'}
                  </>
                ) : (
                  <>
                    <i className={`bi bi-${mode === 'edit' ? 'save' : 'plus-lg'} me-2`}></i>
                    {mode === 'edit' ? 'Actualizar' : 'Crear'}
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export default ParkingModal; 