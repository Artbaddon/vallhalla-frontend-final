import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { AdminPageLayout } from '../../../components/common';
import { useAuth } from '../../../contexts/AuthContext';
import { profileAPI } from '../../../services/api';
import defaultAvatar from '../../../assets/images/default-avatar.jpg';
import './Profile.css';

const coalesceText = (...values) => {
  for (const value of values) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
  }
  for (const value of values) {
    if (value != null && value !== '') return value;
  }
  return '';
};

const coalesceValue = (...values) => {
  for (const value of values) {
    if (value != null && value !== '') return value;
  }
  return null;
};

const formatMembershipDate = (value) => {
  if (!value) return 'No disponible';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No disponible';
  return date.toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

const normalizeProfileData = (raw, fallbackUser = {}) => {
  const fallback = {
    id: fallbackUser?.userId ?? fallbackUser?.id ?? null,
    roleId: fallbackUser?.roleId ?? null,
    roleName: fallbackUser?.roleName ?? '',
    username: fallbackUser?.username ?? '',
    email: fallbackUser?.email ?? '',
    firstName: fallbackUser?.firstName ?? '',
    lastName: fallbackUser?.lastName ?? '',
    fullName: fallbackUser?.username ?? '',
    phone: fallbackUser?.phone ?? '',
    documentType: fallbackUser?.documentType ?? '',
    documentNumber: fallbackUser?.documentNumber ?? '',
    address: fallbackUser?.address ?? '',
    avatarUrl: fallbackUser?.avatarUrl ?? '',
    createdAt: fallbackUser?.createdAt ?? null,
    updatedAt: fallbackUser?.updatedAt ?? null,
  };

  if (!raw) {
    return fallback;
  }

  // First priority: extract the profile object from the response
  const profileData = raw?.profile || raw?.data?.profile || raw;
  
  const candidates = [
    profileData,
    raw?.data,
    raw?.user,
    raw?.data?.user,
    Array.isArray(raw?.results) ? raw?.results[0] : undefined,
    Array.isArray(raw?.data?.results) ? raw?.data?.results[0] : undefined,
    Array.isArray(raw) ? raw[0] : undefined,
  ];

  const base = candidates.find((candidate) => candidate && !Array.isArray(candidate)) ?? fallback;
  
  console.log('🔍 Profile Data Extracted:', profileData);
  console.log('🔍 Base for normalization:', base);
  console.log('🔍 Available keys in base:', Object.keys(base));

  // Extract first_name and last_name from Profile_fullName if they don't exist separately
  let firstName = coalesceText(
    base.first_name,
    base.First_name,
    base.firstName,
    base.User_first_name,
    base.Person_first_name,
    base.Profile_first_name,
    base.Profile_firstName,
    fallback.firstName,
  );
  
  let lastName = coalesceText(
    base.last_name,
    base.Last_name,
    base.lastName,
    base.User_last_name,
    base.Person_last_name,
    base.Profile_last_name,
    base.Profile_lastName,
    fallback.lastName,
  );
  
  // If firstName or lastName are empty, try to split Profile_fullName
  const fullNameFromBackend = coalesceText(
    base.full_name,
    base.Full_name,
    base.Profile_fullName,
  );
  
  if (fullNameFromBackend && !fullNameFromBackend.includes('undefined')) {
    if (!firstName && !lastName) {
      // Split the full name (assuming format: "FirstName LastName" or "FirstName MiddleName LastName")
      const nameParts = fullNameFromBackend.trim().split(/\s+/);
      if (nameParts.length >= 2) {
        firstName = nameParts[0];
        lastName = nameParts.slice(1).join(' '); // Everything after first name is last name
      } else if (nameParts.length === 1) {
        firstName = nameParts[0];
        lastName = '';
      }
    }
  }
  
  // Build fullName, avoiding "undefined undefined" pattern
  let fullName = fullNameFromBackend;
  
  // If fullName contains "undefined" or is invalid, reconstruct or use username
  if (!fullName || fullName.includes('undefined') || fullName.trim() === '') {
    if (firstName && lastName) {
      fullName = `${firstName} ${lastName}`;
    } else if (firstName) {
      fullName = firstName;
    } else if (lastName) {
      fullName = lastName;
    } else {
      fullName = coalesceText(
        base.username, 
        base.User_username, 
        base.Users_name, 
        fallback.username,
        fallback.fullName
      );
    }
  }

  return {
    id: coalesceValue(base.Profile_id, base.id, base.User_id, base.user_id, base.User_FK_ID, fallback.id),
    profileId: coalesceValue(base.Profile_id, base.profile_id, base.id), // ID del perfil para actualizar
    roleId: coalesceValue(base.role_id, base.Role_id, fallback.roleId),
    roleName: coalesceText(base.role_name, base.Role_name, base.role, fallback.roleName),
    username: coalesceText(base.username, base.User_username, base.Users_name, fallback.username),
    email: coalesceText(base.email, base.User_email, base.Users_email, fallback.email),
    firstName,
    lastName,
    fullName,
    phone: coalesceText(
      base.phone, 
      base.phone_number, 
      base.Phone_number, 
      base.User_phone, 
      base.Profile_telephone_number,
      fallback.phone
    ),
    documentType: coalesceText(
      base.document_type, 
      base.doc_type, 
      base.Document_type, 
      base.Profile_document_type,
      fallback.documentType
    ),
    documentNumber: coalesceText(
      base.document_number, 
      base.doc_number, 
      base.Document_number, 
      base.Profile_document_number,
      fallback.documentNumber
    ),
    address: coalesceText(base.address, base.Address, base.User_address, fallback.address),
    avatarUrl: coalesceText(
      base.avatar_url, 
      base.profile_picture, 
      base.Profile_picture, 
      base.Profile_photo,
      fallback.avatarUrl
    ),
    createdAt: coalesceValue(base.created_at, base.createdAt, base.User_createdAt, fallback.createdAt),
    updatedAt: coalesceValue(base.updated_at, base.updatedAt, base.User_updatedAt, fallback.updatedAt),
  };
};

const createProfileDefaultValues = (profile) => ({
  firstName: profile?.firstName ?? '',
  lastName: profile?.lastName ?? '',
  phone: profile?.phone ?? '',
});

const prepareFieldValue = (value) => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return value ?? null;
};

const buildUpdatePayload = (values) => {
  const payload = {};

  // Concatenate first_name and last_name into full_name for backend
  if (values.firstName !== undefined || values.lastName !== undefined) {
    const firstName = prepareFieldValue(values.firstName) || '';
    const lastName = prepareFieldValue(values.lastName) || '';
    const fullName = `${firstName} ${lastName}`.trim();
    
    if (fullName) {
      payload.full_name = fullName;
    }
  }
  
  if (values.phone !== undefined) {
    payload.phone = prepareFieldValue(values.phone);
  }

  return payload;
};

const Profile = () => {
  const { user, updateUser } = useAuth();
  const userId = user?.userId ?? user?.id ?? null;
  const queryClient = useQueryClient();
  
  // Estado para controlar el modo de edición
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const {
    data: rawProfile,
    isLoading: isProfileLoading,
    error: profileError,
  } = useQuery(
    ['profile', userId],
    async () => {
      const response = await profileAPI.getMyProfile();
      console.log('🔍 Profile API Response:', response);
      return response;
    },
    {
      enabled: Boolean(userId),
      staleTime: 1000 * 60 * 5,
      onError: (error) => {
        console.error('Error al cargar el perfil', error);
        toast.error(error.response?.data?.message || 'No se pudo cargar la información del perfil');
      },
    },
  );

  const profile = useMemo(() => {
    console.log('🔍 Raw Profile Data:', rawProfile);
    const normalized = normalizeProfileData(rawProfile, user);
    console.log('✅ Normalized Profile:', normalized);
    return normalized;
  }, [rawProfile, user]);
  const profileDefaults = useMemo(() => createProfileDefaultValues(profile), [profile]);

  const {
    register: profileRegister,
    handleSubmit: submitProfileForm,
    reset: resetProfileForm,
    formState: { errors: profileErrors, isDirty: profileIsDirty, isSubmitting: profileIsSubmitting },
  } = useForm({
    defaultValues: profileDefaults,
  });

  useEffect(() => {
    resetProfileForm(profileDefaults);
  }, [profileDefaults, resetProfileForm]);

  const updateProfileMutation = useMutation(
    ({ profileId, payload }) => profileAPI.updateMyProfile(profileId, payload),
    {
      onSuccess: (response, variables) => {
        console.log('✅ Update Response from Backend:', response);
        console.log('✅ Variables sent:', variables);
        toast.success('Perfil actualizado correctamente');
        
        // Wait a bit before refetching to ensure backend has committed the changes
        setTimeout(() => {
          queryClient.invalidateQueries(['profile', userId]);
        }, 500);
        
        const nextUsername = variables?.username || profile.username || user?.username;
        if (nextUsername) {
          updateUser({ username: nextUsername });
        }
      },
      onError: (error) => {
        console.error('❌ Error al actualizar el perfil:', error);
        console.error('❌ Error response:', error.response?.data);
        toast.error(error.response?.data?.message || 'No se pudo actualizar el perfil');
      },
    },
  );

  const changePasswordMutation = useMutation(
    ({ currentPassword, newPassword }) => profileAPI.changePassword(currentPassword, newPassword),
    {
      onSuccess: (response) => {
        console.log('✅ Password changed successfully:', response);
        toast.success('Contraseña cambiada correctamente');
        resetPasswordForm();
      },
      onError: (error) => {
        console.error('❌ Error al cambiar la contraseña:', error);
        console.error('❌ Error response:', error.response?.data);
        const errorMessage = error.response?.data?.error || error.response?.data?.message || 'No se pudo cambiar la contraseña';
        toast.error(errorMessage);
      },
    },
  );

  const {
    register: passwordRegister,
    handleSubmit: submitPasswordForm,
    reset: resetPasswordForm,
    watch: watchPasswordFields,
    formState: { errors: passwordErrors },
  } = useForm({
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSubmitProfile = async (values) => {
    if (!profile.profileId && !profile.id && !userId) {
      toast.error('No se pudo identificar el perfil del usuario.');
      return;
    }
    const payload = buildUpdatePayload(values);
    const profileId = profile.profileId || profile.id;
    console.log('📤 Update Payload:', payload);
    console.log('📤 Profile ID:', profileId);
    await updateProfileMutation.mutateAsync({ profileId, payload });
    setIsEditingProfile(false); // Salir del modo edición después de guardar
  };
  
  const handleCancelEdit = () => {
    resetProfileForm(profileDefaults); // Restaurar valores originales
    setIsEditingProfile(false);
  };

  const onSubmitPassword = async (values) => {
    // Validate that passwords are provided
    if (!values.currentPassword || !values.newPassword) {
      toast.error('Por favor complete todos los campos');
      return;
    }

    // Validate that new password is different from current
    if (values.newPassword === values.currentPassword) {
      toast.error('La nueva contraseña debe ser diferente a la actual');
      return;
    }

    // Validate that new password and confirmation match
    if (values.newPassword !== values.confirmPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }

    // Validate password strength (optional)
    if (values.newPassword.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    try {
      await changePasswordMutation.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
    } catch (error) {
      // Error is already handled by the mutation's onError
      console.error('Password change failed:', error);
    }
  };

  const newPasswordValue = watchPasswordFields('newPassword');

  if (!userId) {
    return (
      <AdminPageLayout
        title="Mi Perfil"
        description="Administre su información personal"
      >
        <div className="alert alert-warning" role="alert">
          No se pudo obtener la información del usuario. Inicie sesión nuevamente.
        </div>
      </AdminPageLayout>
    );
  }

  if (isProfileLoading && !profile.fullName) {
    return (
      <AdminPageLayout
        title="Mi Perfil"
        description="Administre su información personal"
      >
        <div className="d-flex justify-content-center py-5">
          <div className="spinner-border text-primary" role="status" aria-hidden="true"></div>
        </div>
      </AdminPageLayout>
    );
  }

  return (
    <AdminPageLayout
      title="Mi Perfil"
      description="Administre su información personal y credenciales"
    >
      {profileError && (
        <div className="alert alert-warning" role="alert">
          <i className="bi bi-exclamation-triangle me-2"></i>
          {profileError.response?.data?.message || 'Mostrando la información más reciente disponible.'}
        </div>
      )}

      <div className="profile-grid">
        <div className="card profile-card profile-summary-card">
          <div className="card-body">
            <div className="text-center">
              <div className="profile-avatar-wrapper mx-auto">
                <img
                  src={profile.avatarUrl || defaultAvatar}
                  alt={profile.fullName || profile.username || 'Avatar'}
                  className="profile-avatar"
                />
              </div>
              <h4 className="mb-1">{profile.fullName || profile.username || 'Usuario'}</h4>
              {profile.roleName && (
                <span className="badge rounded-pill text-bg-primary-soft mb-3">
                  <i className="bi bi-shield-lock me-1"></i>
                  {profile.roleName}
                </span>
              )}
            </div>

            <div className="profile-meta">
              <div className="profile-meta-item">
                <span className="profile-meta-label">Usuario</span>
                <span className="profile-meta-value">{profile.username || 'No disponible'}</span>
              </div>
              <div className="profile-meta-item">
                <span className="profile-meta-label">Correo electrónico</span>
                <span className="profile-meta-value">{profile.email || 'No disponible'}</span>
              </div>
              <div className="profile-meta-item">
                <span className="profile-meta-label">Teléfono</span>
                <span className="profile-meta-value">{profile.phone || 'No registrado'}</span>
              </div>
              <div className="profile-meta-item">
                <span className="profile-meta-label">Documento</span>
                <span className="profile-meta-value">
                  {profile.documentNumber
                    ? `${profile.documentType ? `${profile.documentType} · ` : ''}${profile.documentNumber}`
                    : 'No registrado'}
                </span>
              </div>
              <div className="profile-meta-item">
                <span className="profile-meta-label">Dirección</span>
                <span className="profile-meta-value">{profile.address || 'No registrada'}</span>
              </div>
              <div className="profile-meta-item">
                <span className="profile-meta-label">Miembro desde</span>
                <span className="profile-meta-value">{formatMembershipDate(profile.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card profile-card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-start mb-4">
              <div>
                <h5 className="card-title mb-1">Información personal</h5>
                <p className="text-muted mb-0">
                  {isEditingProfile 
                    ? 'Actualice los datos asociados a su cuenta.'
                    : 'Consulte su información personal.'}
                </p>
              </div>
              {!isEditingProfile && (
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm"
                  onClick={() => setIsEditingProfile(true)}
                >
                  <i className="bi bi-pencil me-1"></i>
                  Editar
                </button>
              )}
            </div>

            <form onSubmit={submitProfileForm(onSubmitProfile)}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="profile-first-name" className="form-label">
                    Nombres
                  </label>
                  <input
                    id="profile-first-name"
                    type="text"
                    className={`form-control${profileErrors.firstName ? ' is-invalid' : ''}`}
                    placeholder="Ingrese sus nombres"
                    {...profileRegister('firstName', {
                      required: 'Los nombres son requeridos'
                    })}
                    disabled={!isEditingProfile || updateProfileMutation.isLoading || profileIsSubmitting}
                  />
                  {profileErrors.firstName && (
                    <div className="invalid-feedback">{profileErrors.firstName.message}</div>
                  )}
                </div>

                <div className="col-md-6">
                  <label htmlFor="profile-last-name" className="form-label">
                    Apellidos
                  </label>
                  <input
                    id="profile-last-name"
                    type="text"
                    className={`form-control${profileErrors.lastName ? ' is-invalid' : ''}`}
                    placeholder="Ingrese sus apellidos"
                    {...profileRegister('lastName', {
                      required: 'Los apellidos son requeridos'
                    })}
                    disabled={!isEditingProfile || updateProfileMutation.isLoading || profileIsSubmitting}
                  />
                  {profileErrors.lastName && (
                    <div className="invalid-feedback">{profileErrors.lastName.message}</div>
                  )}
                </div>

                <div className="col-md-6">
                  <label htmlFor="profile-phone" className="form-label">
                    Teléfono de contacto
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    className={`form-control${profileErrors.phone ? ' is-invalid' : ''}`}
                    placeholder="Ingrese su número de contacto"
                    {...profileRegister('phone', {
                      required: 'El teléfono es requerido',
                      pattern: {
                        value: /^[0-9\s\-+()]+$/,
                        message: 'Ingrese un número de teléfono válido'
                      }
                    })}
                    disabled={!isEditingProfile || updateProfileMutation.isLoading || profileIsSubmitting}
                  />
                  {profileErrors.phone && (
                    <div className="invalid-feedback">{profileErrors.phone.message}</div>
                  )}
                </div>
              </div>

              {isEditingProfile && (
                <div className="profile-form-actions">
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={handleCancelEdit}
                    disabled={updateProfileMutation.isLoading || profileIsSubmitting}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={
                      updateProfileMutation.isLoading ||
                      profileIsSubmitting ||
                      !profileIsDirty
                    }
                  >
                    {updateProfileMutation.isLoading || profileIsSubmitting ? (
                      <>
                        <span
                          className="spinner-border spinner-border-sm me-2"
                          role="status"
                          aria-hidden="true"
                        ></span>
                        Guardando...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check-lg me-1"></i>
                        Guardar cambios
                      </>
                    )}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>

      <div className="card profile-card profile-password-card">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-start mb-4">
            <div>
              <h5 className="card-title mb-1">Seguridad y acceso</h5>
              <p className="text-muted mb-0">
                Actualice su contraseña periódicamente para mantener la cuenta protegida.
              </p>
            </div>
          </div>

          <form onSubmit={submitPasswordForm(onSubmitPassword)} className="profile-password-form">
            <div className="row g-3">
              <div className="col-md-4">
                <label htmlFor="profile-current-password" className="form-label">
                  Contraseña actual
                </label>
                <input
                  id="profile-current-password"
                  type="password"
                  className={`form-control${passwordErrors.currentPassword ? ' is-invalid' : ''}`}
                  placeholder="Ingrese su contraseña actual"
                  {...passwordRegister('currentPassword', {
                    required: 'La contraseña actual es obligatoria',
                  })}
                  disabled={changePasswordMutation.isLoading}
                />
                {passwordErrors.currentPassword && (
                  <div className="invalid-feedback">{passwordErrors.currentPassword.message}</div>
                )}
              </div>

              <div className="col-md-4">
                <label htmlFor="profile-new-password" className="form-label">
                  Nueva contraseña
                </label>
                <input
                  id="profile-new-password"
                  type="password"
                  className={`form-control${passwordErrors.newPassword ? ' is-invalid' : ''}`}
                  placeholder="Mínimo 6 caracteres"
                  {...passwordRegister('newPassword', {
                    required: 'Ingrese una nueva contraseña',
                    minLength: {
                      value: 6,
                      message: 'La contraseña debe tener al menos 6 caracteres',
                    },
                  })}
                  disabled={changePasswordMutation.isLoading}
                />
                {passwordErrors.newPassword && (
                  <div className="invalid-feedback">{passwordErrors.newPassword.message}</div>
                )}
              </div>

              <div className="col-md-4">
                <label htmlFor="profile-confirm-password" className="form-label">
                  Confirmar nueva contraseña
                </label>
                <input
                  id="profile-confirm-password"
                  type="password"
                  className={`form-control${passwordErrors.confirmPassword ? ' is-invalid' : ''}`}
                  placeholder="Repita la nueva contraseña"
                  {...passwordRegister('confirmPassword', {
                    required: 'Confirme la nueva contraseña',
                    validate: (value) =>
                      value === newPasswordValue || 'Las contraseñas no coinciden',
                  })}
                  disabled={changePasswordMutation.isLoading}
                />
                {passwordErrors.confirmPassword && (
                  <div className="invalid-feedback">{passwordErrors.confirmPassword.message}</div>
                )}
              </div>
            </div>

            <div className="profile-form-actions justify-content-start">
              <button
                type="button"
                className="btn btn-light"
                onClick={() => resetPasswordForm()}
                disabled={changePasswordMutation.isLoading}
              >
                Limpiar
              </button>
              <button
                type="submit"
                className="btn btn-outline-primary"
                disabled={changePasswordMutation.isLoading}
              >
                {changePasswordMutation.isLoading ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    ></span>
                    Actualizando...
                  </>
                ) : (
                  <>
                    <i className="bi bi-shield-lock-fill me-2"></i>
                    Cambiar contraseña
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AdminPageLayout>
  );
};

export default Profile;