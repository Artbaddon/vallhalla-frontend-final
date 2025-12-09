import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import Modal from "react-modal";
import "./PaymentModal.css";

const PaymentModal = ({
  show,
  onHide,
  onSubmit,
  payment,
  isLoading,
  owners,
  allowBulk = false,
  isOwnerRole = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    setValue,
    watch,
  } = useForm();

  useEffect(() => {
    setIsOpen(show);

    if (show && payment) {
      setValue("owner_id", payment.owner_id || "");
      setValue("amount", payment.amount || "");
    } else if (show) {
      reset();
      if (!allowBulk && owners?.length === 1) {
        const owner = owners[0];
        const ownerId = owner?.Owner_id ?? owner?.id;
        if (ownerId != null) {
          setValue("owner_id", ownerId.toString());
        }
      }
    }
  }, [allowBulk, owners, payment, reset, setValue, show]);

  const handleClose = () => {
    setIsOpen(false);
    reset();
    onHide();
  };

  const onSubmitForm = (data) => {
    const submitData = {
      ...data,
      owner_id: data.owner_id === "all" ? "all" : parseInt(data.owner_id),
      amount: parseFloat(data.amount),
    };
    onSubmit(submitData);
  };

  const ownerOptions = [
    ...(allowBulk ? [{ value: "all", label: "TODOS LOS PROPIETARIOS" }] : []),
    ...(owners || []).map((owner) => ({
      value: owner.Owner_id,
      label: owner.Profile_fullName || `Propietario #${owner.Owner_id}`,
    })),
  ];

  const ownerSelectDisabled = !allowBulk && owners?.length === 1 && isOwnerRole;

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={handleClose}
      className="payment-modal"
      overlayClassName="modal-overlay"
      contentLabel={payment ? "Editar Pago" : "Nuevo Pago"}
    >
      <div className="modal-header">
        <h5 className="modal-title">
          {payment ? "Editar Pago" : "Registrar Pago"}
        </h5>
        <button
          type="button"
          className="btn-close"
          onClick={handleClose}
          aria-label="Close"
        ></button>
      </div>

      <form onSubmit={handleSubmit(onSubmitForm)}>
        <div className="modal-body">
          <div className="mb-3">
            <label htmlFor="owner_id" className="form-label">
              Propietario <span className="text-danger">*</span>
            </label>
            <select
              id="owner_id"
              className={`form-select ${errors.owner_id ? "is-invalid" : ""}`}
              {...register("owner_id", {
                required: "El propietario es requerido",
              })}
              disabled={ownerSelectDisabled}
            >
              <option value="">Seleccionar propietario...</option>
              {ownerOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors.owner_id && (
              <div className="invalid-feedback">{errors.owner_id.message}</div>
            )}
          </div>

          <div className="mb-3">
            <label htmlFor="amount" className="form-label">
              Monto <span className="text-danger">*</span>
            </label>
            <input
              type="number"
              id="amount"
              className={`form-control ${errors.amount ? "is-invalid" : ""}`}
              placeholder="0.00"
              step="0.01"
              {...register("amount", {
                required: "El monto es requerido",
                min: { value: 0.01, message: "El monto debe ser mayor a 0" },
              })}
            />
            {errors.amount && (
              <div className="invalid-feedback">{errors.amount.message}</div>
            )}
          </div>

          {/* Mostrar alerta si es para todos */}
          {allowBulk && watch("owner_id") === "all" && (
            <div className="alert alert-info">
              <i className="bi bi-info-circle me-2"></i>
              Se creará un pago para todos los propietarios (
              {owners?.length || 0})
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClose}
            disabled={isLoading}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <span
                  className="spinner-border spinner-border-sm me-2"
                  role="status"
                  aria-hidden="true"
                ></span>
                Guardando...
              </>
            ) : payment ? (
              "Actualizar"
            ) : (
              "Registrar"
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default PaymentModal;