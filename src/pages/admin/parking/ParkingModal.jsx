import React, { useState, useEffect } from "react";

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

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-container" style={{ maxWidth: '600px' }}>
        <div className="modal-header">
          <h2>{mode === 'edit' ? 'Editar Parqueadero' : mode === 'view' ? 'Ver Parqueadero' : 'Nuevo Parqueadero'}</h2>
          <button type="button" className="btn-close" onClick={onClose} disabled={isLoading}>
            <i className="bi bi-x"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {/* Number Field */}
            <div className="mb-3">
              <label htmlFor="number" className="form-label">
                Número de Parqueadero <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                className="form-control"
                id="number"
                name="number"
                value={formData.number}
                onChange={handleChange}
                placeholder="Ej: A-101, B-205, S1-24"
                required
                disabled={isViewMode}
              />
            </div>

            <div className="row">
              {/* Type Field */}
              <div className="col-md-6">
                <div className="mb-3">
                  <label htmlFor="type_id" className="form-label">
                    Tipo <span className="text-danger">*</span>
                  </label>
                  <select
                    className="form-select"
                    id="type_id"
                    name="type_id"
                    value={formData.type_id}
                    onChange={handleChange}
                    required
                    disabled={isViewMode}
                  >
                    {PARKING_TYPES.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Status Field */}
              <div className="col-md-6">
                <div className="mb-3">
                  <label htmlFor="status_id" className="form-label">
                    Estado <span className="text-danger">*</span>
                  </label>
                  <select
                    className="form-select"
                    id="status_id"
                    name="status_id"
                    value={formData.status_id}
                    onChange={handleChange}
                    required
                    disabled={isViewMode}
                  >
                    {PARKING_STATUSES.map((status) => (
                      <option key={status.id} value={status.id}>
                        {status.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Vehicle Type Field */}
            <div className="mb-3">
              <label htmlFor="vehicle_type_id" className="form-label">
                Tipo de Vehículo (Opcional)
              </label>
              <select
                className="form-select"
                id="vehicle_type_id"
                name="vehicle_type_id"
                value={formData.vehicle_type_id}
                onChange={handleChange}
                disabled={isViewMode}
              >
                <option value="">Sin especificar</option>
                {vehicleTypes.map((vType) => {
                  const id = vType.Vehicle_type_id ?? vType.id;
                  const name = vType.Vehicle_type_name ?? vType.name ?? `Tipo ${id}`;
                  return (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Owner Assignment Field */}
            <div className="mb-3">
              <label htmlFor="user_id" className="form-label">
                Propietario Asignado (Opcional)
              </label>
              <select
                className="form-select"
                id="user_id"
                name="user_id"
                value={formData.user_id}
                onChange={handleChange}
                disabled={isViewMode}
              >
                <option value="">Sin asignar</option>
                {owners.map((owner) => {
                  // Support multiple property name patterns from backend
                  const userId = owner.User_FK_ID ?? owner.user_id ?? owner.User_id;
                  const ownerId = owner.Owner_id ?? owner.id ?? owner.owner_id;
                  const firstName = owner.Owner_first_name ?? owner.first_name ?? owner.firstName ?? '';
                  const lastName = owner.Owner_last_name ?? owner.last_name ?? owner.lastName ?? '';
                  const fullName = owner.Profile_fullName ?? owner.fullName ?? `${firstName} ${lastName}`.trim();
                  const userName = owner.Users_name ?? owner.username ?? owner.name ?? '';
                  const email = owner.Users_email ?? owner.email ?? owner.Owner_email ?? '';
                  const displayName = fullName || userName || email || `Propietario ${ownerId}`;
                  
                  return (
                    <option key={userId ?? ownerId} value={userId}>
                      {displayName} {email && fullName ? `(${email})` : ''}
                    </option>
                  );
                })}
              </select>
              <small className="form-text text-muted">
                Seleccione un propietario para asignar este parqueadero
              </small>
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