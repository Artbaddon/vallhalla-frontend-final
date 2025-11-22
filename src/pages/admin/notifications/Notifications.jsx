import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { notificationsAPI, usersAPI } from '../../../services/api';
import useFeatureAccess from '../../../hooks/useFeatureAccess';
import useNotificationsFeed from '../../../hooks/useNotificationsFeed';
import { DynamicModal } from '../../../components/common';

const coalesceText = (...values) => {
  for (const value of values) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) {
        return trimmed;
      }
    }
  }
  for (const value of values) {
    if (value != null && value !== '') {
      return String(value);
    }
  }
  return '';
};

const extractUsersFromResponse = (payload) => {
  const candidates = [
    payload,
    payload?.users,
    payload?.data,
    payload?.data?.users,
    payload?.results,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate;
    }
  }

  return [];
};

const resolveUserId = (user) => {
  const candidates = [
    user?.User_id,
    user?.user_id,
    user?.id,
    user?.ID,
    user?.Users_id,
  ];

  return candidates.find((candidate) => candidate !== null && candidate !== undefined);
};

const buildUserOption = (user) => {
  const id = resolveUserId(user);
  if (id === null || id === undefined) {
    return null;
  }

  const firstName = coalesceText(
    user?.first_name,
    user?.First_name,
    user?.User_first_name,
    user?.Profile_first_name,
  );

  const lastName = coalesceText(
    user?.last_name,
    user?.Last_name,
    user?.User_last_name,
    user?.Profile_last_name,
  );

  const composedName = [firstName, lastName].filter(Boolean).join(' ').trim();

  const displayName = coalesceText(
    user?.full_name,
    user?.Full_name,
    composedName,
    user?.Users_name,
    user?.username,
    user?.User_username,
    user?.email,
    user?.User_email,
    `Usuario ${id}`,
  );

  const email = coalesceText(user?.email, user?.User_email);
  const username = coalesceText(user?.username, user?.User_username, user?.Users_name);

  const details = coalesceText(
    email && email !== displayName ? email : '',
    username && username !== displayName ? username : '',
  );

  const label = details ? `${displayName} · ${details}` : displayName;

  return {
    value: String(id),
    label,
  };
};

const notificationTypes = [
  { id: 1, name: 'Información General' },
  { id: 2, name: 'Mantenimiento' },
  { id: 3, name: 'Eventos' },
  { id: 4, name: 'Seguridad' },
  { id: 5, name: 'Administración' },
];

const Notifications = () => {
  const { can } = useFeatureAccess('notifications');
  const queryClient = useQueryClient();

  const [showModal, setShowModal] = useState(false);
  const [editingNotification, setEditingNotification] = useState(null);
  const [formData, setFormData] = useState({
    type_id: '1',
    description: '',
    user_id: null,
  });

  const notificationsScope = can.canCreate ? 'all' : 'user';

  const {
    notifications,
    isLoading,
    error,
  } = useNotificationsFeed({ scope: notificationsScope });

  const notificationsToRender = useMemo(() => notifications ?? [], [notifications]);
  const isInitialLoading = isLoading && notificationsToRender.length === 0;

  const shouldLoadUserOptions = showModal && (can.canCreate || can.canEdit);

  const {
    data: modalUsers = [],
    isLoading: isUsersLoading,
    error: usersError,
  } = useQuery(
    ['notifications', 'modal-users'],
    async () => {
      const response = await usersAPI.getAll();
      return extractUsersFromResponse(response);
    },
    {
      enabled: shouldLoadUserOptions,
      staleTime: 5 * 60 * 1000,
    }
  );

  const userOptions = useMemo(() => {
    if (!Array.isArray(modalUsers)) {
      return [];
    }
    return modalUsers
      .map((user) => buildUserOption(user))
      .filter((option) => option && option.value);
  }, [modalUsers]);

  const selectedUserValue = formData.user_id != null ? String(formData.user_id) : '';

  const hasSelectedUserOption = useMemo(() => {
    if (!selectedUserValue) {
      return true;
    }
    return userOptions.some((option) => option.value === selectedUserValue);
  }, [userOptions, selectedUserValue]);

  const resetForm = () => {
    setFormData({
      type_id: '1',
      description: '',
      user_id: null,
    });
  };

  const handleCreate = () => {
    if (!can.canCreate) {
      toast.error('No tiene permisos para crear notificaciones');
      return;
    }

    setEditingNotification(null);
    resetForm();
    setShowModal(true);
  };

  const handleEdit = (notification) => {
    if (!can.canEdit) {
      toast.error('No tiene permisos para editar notificaciones');
      return;
    }

    setEditingNotification(notification);
    setFormData({
      type_id: notification.Notification_type_FK_ID?.toString() || '1',
      description: notification.Notification_description || '',
      user_id: notification.Notification_User_FK_ID
        ? String(notification.Notification_User_FK_ID)
        : null,
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingNotification(null);
    resetForm();
  };

  const buildPayload = (values) => {
    const trimmedDescription = values.description.trim();
    const rawUserId = values.user_id;
    const numericUserId =
      rawUserId === null || rawUserId === ''
        ? 0
        : Number(rawUserId);

    return {
      type_id: parseInt(values.type_id, 10),
      description: trimmedDescription,
      user_id: Number.isFinite(numericUserId) && numericUserId > 0 ? numericUserId : 0,
    };
  };

  const invalidateNotifications = () => {
    queryClient.invalidateQueries('notifications');
  };

  const createMutation = useMutation((payload) => notificationsAPI.create(payload), {
    onSuccess: () => {
      toast.success('Notificación creada exitosamente');
      invalidateNotifications();
      closeModal();
    },
    onError: (mutationError) => {
      console.error('Error al crear la notificación:', mutationError);
      toast.error(mutationError.response?.data?.error || 'Error al crear la notificación');
    },
  });

  const updateMutation = useMutation(
    ({ id, payload }) => notificationsAPI.update(id, payload),
    {
      onSuccess: () => {
        toast.success('Notificación actualizada exitosamente');
        invalidateNotifications();
        closeModal();
      },
      onError: (mutationError) => {
        console.error('Error al actualizar la notificación:', mutationError);
        toast.error(mutationError.response?.data?.error || 'Error al actualizar la notificación');
      },
    }
  );

  const deleteMutation = useMutation((id) => notificationsAPI.delete(id), {
    onSuccess: () => {
      toast.success('Notificación eliminada exitosamente');
      invalidateNotifications();
    },
    onError: (mutationError) => {
      console.error('Error al eliminar la notificación:', mutationError);
      toast.error(mutationError.response?.data?.error || 'Error al eliminar la notificación');
    },
  });

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!formData.description.trim()) {
      toast.error('La descripción es requerida');
      return;
    }

    const payload = buildPayload(formData);

    try {
      if (editingNotification) {
        await updateMutation.mutateAsync({
          id: editingNotification.Notification_id,
          payload,
        });
      } else {
        await createMutation.mutateAsync(payload);
      }
    } catch (mutationError) {
      // The toast is handled in onError; keeping catch to avoid console warnings.
      console.error('Error en la operación de notificaciones:', mutationError);
    }
  };

  const handleDelete = async (notification) => {
    if (!can.canDelete) {
      toast.error('No tiene permisos para eliminar notificaciones');
      return;
    }

    const confirmed = window.confirm('¿Está seguro de que desea eliminar esta notificación?');
    if (!confirmed) {
      return;
    }

    try {
      await deleteMutation.mutateAsync(notification.Notification_id);
    } catch (mutationError) {
      console.error('Error al eliminar la notificación:', mutationError);
    }
  };

  const getTypeName = (typeId) => {
    const type = notificationTypes.find(t => t.id === typeId);
    return type ? type.name : 'Desconocido';
  };

  const formatDate = (dateString) => {
    if (!dateString) {
      return 'Sin fecha';
    }

    const parsedDate = new Date(dateString);
    if (Number.isNaN(parsedDate.getTime())) {
      return 'Sin fecha';
    }

    return parsedDate.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (isInitialLoading) {
    return (
      <div className="container-fluid p-4">
        <div className="text-center">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Cargando...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-fluid p-4">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2>Gestión de Notificaciones</h2>
        {can.canCreate && (
          <button
            className="btn btn-primary"
            onClick={handleCreate}
            disabled={createMutation.isLoading || updateMutation.isLoading}
          >
            <i className="bi bi-plus me-2"></i>
            Crear Notificación
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert-warning" role="alert">
          Ocurrió un error al cargar las notificaciones. Intente nuevamente.
        </div>
      )}

      <div className="card">
        <div className="card-body">
          <div className="table-responsive">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Tipo</th>
                  <th>Descripción</th>
                  <th>Alcance</th>
                  <th>Fecha</th>
                  {can.canEdit || can.canDelete ? <th>Acciones</th> : null}
                </tr>
              </thead>
              <tbody>
                {notificationsToRender.length === 0 ? (
                  <tr>
                    <td
                      colSpan={can.canEdit || can.canDelete ? 6 : 5}
                      className="text-center py-4"
                    >
                      <i className="bi bi-bell display-4 text-muted"></i>
                      <p className="text-muted mt-2">No hay notificaciones registradas</p>
                    </td>
                  </tr>
                ) : (
                  notificationsToRender.map((notification) => (
                    <tr key={notification.Notification_id}>
                      <td>{notification.Notification_id}</td>
                      <td>
                        <span className="badge bg-info">
                          {getTypeName(notification.Notification_type_FK_ID)}
                        </span>
                      </td>
                      <td>
                        <div className="text-truncate" style={{ maxWidth: '300px' }}>
                          {notification.Notification_description}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            notification.Notification_User_FK_ID ? 'bg-warning' : 'bg-success'
                          }`}
                        >
                          {notification.Notification_User_FK_ID
                            ? 'Usuario específico'
                            : 'Global'}
                        </span>
                      </td>
                      <td>
                        <small className="text-muted">
                          {formatDate(notification.Notification_createdAt)}
                        </small>
                      </td>
                      {(can.canEdit || can.canDelete) && (
                        <td>
                          <div className="btn-group">
                            {can.canEdit && (
                              <button
                                className="btn btn-sm btn-outline-warning"
                                onClick={() => handleEdit(notification)}
                              >
                                <i className="bi bi-pencil"></i>
                              </button>
                            )}
                            {can.canDelete && (
                              <button
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => handleDelete(notification)}
                              >
                                <i className="bi bi-trash"></i>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showModal && (
        <DynamicModal
          isOpen={showModal}
          onClose={closeModal}
          title={editingNotification ? 'Editar Notificación' : 'Crear Notificación'}
          onSubmit={handleSubmit}
          submitText={editingNotification ? 'Actualizar' : 'Crear'}
          isSubmitting={createMutation.isLoading || updateMutation.isLoading}
        >
          <div className="mb-3">
            <label className="form-label">Tipo de Notificación</label>
            <select
              className="form-select"
              value={formData.type_id}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  type_id: event.target.value,
                })
              }
              required
            >
              {notificationTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-3">
            <label className="form-label">Descripción</label>
            <textarea
              className="form-control"
              rows="4"
              value={formData.description}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  description: event.target.value,
                })
              }
              placeholder="Escriba el contenido de la notificación..."
              required
            />
          </div>

          <div className="mb-3">
            <div className="form-check">
              <input
                className="form-check-input"
                type="checkbox"
                id="globalNotification"
                checked={formData.user_id === null}
                onChange={(event) =>
                  setFormData({
                    ...formData,
                    user_id: event.target.checked ? null : '',
                  })
                }
              />
              <label className="form-check-label" htmlFor="globalNotification">
                Notificación global (visible para todos)
              </label>
            </div>
            <small className="text-muted">
              Las notificaciones globales se muestran en la página principal
            </small>

            {formData.user_id !== null && (
              <div className="mt-3">
                <label className="form-label" htmlFor="notification-user-id">
                  Seleccione el destinatario de la notificación
                </label>
                <select
                  id="notification-user-id"
                  className="form-select"
                  value={selectedUserValue}
                  onChange={(event) => {
                    const { value } = event.target;
                    setFormData({
                      ...formData,
                      user_id: value === '' ? null : value,
                    });
                  }}
                  disabled={isUsersLoading}
                >
                  <option value="">
                    {isUsersLoading
                      ? 'Cargando usuarios...'
                      : 'Seleccione un usuario específico'}
                  </option>
                  {!hasSelectedUserOption && selectedUserValue && (
                    <option value={selectedUserValue}>
                      Usuario seleccionado (ID {selectedUserValue})
                    </option>
                  )}
                  {userOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {usersError && (
                  <small className="text-danger d-block mt-2">
                    No se pudo cargar la lista de usuarios. Intente nuevamente.
                  </small>
                )}
                {!usersError && !isUsersLoading && userOptions.length === 0 && (
                  <small className="text-muted d-block mt-2">
                    No se encontraron usuarios disponibles.
                  </small>
                )}
                <small className="text-muted d-block mt-2">
                  Deje la notificación como global si desea que todos la vean.
                </small>
              </div>
            )}
          </div>
        </DynamicModal>
      )}
    </div>
  );
};

export default Notifications; 