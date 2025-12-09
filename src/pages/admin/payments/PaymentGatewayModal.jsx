import React, { useState } from "react";
import "./PaymentGatewayModal.css";

const PaymentGatewayModal = ({ show, payment, onClose, onPaymentSuccess }) => {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    phone: "",
    email: "",
  });
  const [processing, setProcessing] = useState(false);

  if (!show) return null;

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    // Formatear número de teléfono
    if (name === "phone") {
      const cleanValue = value.replace(/\D/g, "");
      let formattedValue = cleanValue;

      if (cleanValue.length > 0) {
        formattedValue = cleanValue.replace(
          /(\d{3})(\d{3})(\d{4})/,
          "$1 $2 $3"
        );
        if (formattedValue.length > 12)
          formattedValue = formattedValue.slice(0, 12);
      }

      setFormData((prev) => ({ ...prev, [name]: formattedValue }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const validateForm = () => {
    const phoneClean = formData.phone.replace(/\D/g, "");

    if (phoneClean.length !== 10) {
      alert("Número de teléfono debe tener 10 dígitos");
      return false;
    }

    if (!formData.email.includes("@")) {
      alert("Email inválido");
      return false;
    }

    return true;
  };

  const handleNequiPayment = async () => {
    if (!validateForm()) return;

    setProcessing(true);
    setStep(3); // Mostrar pantalla de procesando

    try {
      // 1. Preparar los datos del pago
      const paymentData = {
        ...payment,
        customer_phone: formData.phone.replace(/\D/g, ""), // Quitar espacios
        customer_email: formData.email,
        phone: formData.phone, // Mantener formato para display
        email: formData.email,
        paymentGateway: "wompi",
        paymentMethod: "nequi",
      };

      console.log("Datos enviados al pago:", paymentData);

      // 2. Simular tiempo de procesamiento (esto sería real con Wompi)
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // 3. Aquí normalmente se llamaría a Wompi, pero por ahora
      // pasamos los datos al padre para que haga la validación real
      setStep(4); // Mostrar pantalla de "esperando confirmación"

      // 4. Llamar a la función del padre CON los datos completos
      onPaymentSuccess(paymentData);
    } catch (error) {
      console.error("Error en pago Nequi:", error);
      // Mostrar error en step 4
      setStep(4);
    } finally {
      setProcessing(false);
    }
  };

  const renderStep1 = () => (
    <div className="payment-details">
      <div className="gateway-header">
        <img
          src="https://www.wompi.co/wp-content/uploads/2020/09/logo_wompi.svg"
          alt="Wompi"
          className="gateway-logo"
          style={{ height: "40px", marginBottom: "1rem" }}
        />
        <p className="text-muted">Pasarela de Pago Digital</p>
      </div>

      <div className="payment-summary">
        <h5>Resumen de Pago</h5>
        <div className="summary-item">
          <span>Descripción:</span>
          <strong>{payment.description || "Pago de cuota"}</strong>
        </div>
        <div className="summary-item">
          <span>Referencia:</span>
          <strong>
            {payment.Payment_reference_number || payment.referenceNumber}
          </strong>
        </div>
        <div className="summary-item">
          <span>Fecha límite:</span>
          <strong>
            {new Date(payment.Payment_date || payment.date).toLocaleDateString(
              "es-ES"
            )}
          </strong>
        </div>
        <div className="summary-item total">
          <span>Total a pagar:</span>
          <strong className="text-success">
            {formatCurrency(payment.Payment_total_payment || payment.amount)}
          </strong>
        </div>
      </div>

      <div className="text-center mt-4">
        <button className="btn btn-primary btn-lg" onClick={() => setStep(2)}>
          Continuar con Nequi
          <i className="bi bi-arrow-right ms-2"></i>
        </button>
      </div>
    </div>
  );

  const renderStep2 = () => (
    <div className="payment-form">
      <div className="gateway-header mb-4">
        <h4 style={{ color: "#662D91" }}>Pago con Nequi</h4>
        <p className="text-muted">
          Ingresa tus datos para recibir la solicitud de pago
        </p>
      </div>

      <div className="nequi-form">
        <div className="alert alert-info">
          <i className="bi bi-info-circle me-2"></i>
          Recibirás una notificación en la app de Nequi para autorizar el pago
        </div>

        <div className="mb-4">
          <label className="form-label">
            Número de teléfono Nequi <span className="text-danger">*</span>
          </label>
          <input
            type="tel"
            className="form-control"
            name="phone"
            placeholder="3001234567"
            value={formData.phone}
            onChange={handleInputChange}
            required
          />
          <small className="text-muted">Solo números, sin espacios</small>
        </div>

        <div className="mb-4">
          <label className="form-label">
            Email para recibo <span className="text-danger">*</span>
          </label>
          <input
            type="email"
            className="form-control"
            name="email"
            placeholder="correo@ejemplo.com"
            value={formData.email}
            onChange={handleInputChange}
            required
          />
        </div>

        <div className="d-flex justify-content-between mt-4">
          <button
            className="btn btn-outline-secondary"
            onClick={() => setStep(1)}
            disabled={processing}
          >
            <i className="bi bi-arrow-left me-2"></i>
            Volver
          </button>
          <button
            className="btn btn-primary"
            onClick={handleNequiPayment}
            disabled={processing || !formData.phone || !formData.email}
          >
            {processing ? (
              <>
                <span className="spinner-border spinner-border-sm me-2"></span>
                Procesando...
              </>
            ) : (
              "Autorizar Pago"
            )}
          </button>
        </div>
      </div>
    </div>
  );

  const renderStep3 = () => (
    <div className="processing-payment text-center py-5">
      <div
        className="spinner-border text-primary mb-4"
        style={{ width: "3rem", height: "3rem" }}
      >
        <span className="visually-hidden">Loading...</span>
      </div>
      <h4>Enviando solicitud de pago...</h4>
      <p className="text-muted">Por favor espera</p>
    </div>
  );

  const renderStep4 = () => (
    <div className="payment-result text-center py-5">
      <div
        className="spinner-border text-info mb-4"
        style={{ width: "3rem", height: "3rem" }}
      >
        <span className="visually-hidden">Loading...</span>
      </div>
      <h4>Esperando confirmación...</h4>
      <p className="text-muted">
        Verifica la app de Nequi en tu teléfono
        <br />
        <small>La ventana se cerrará automáticamente cuando se complete</small>
      </p>
    </div>
  );

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="payment-gateway-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h5 className="modal-title mb-0">
            {step === 1 && "📝 Detalles del Pago"}
            {step === 2 && "📱 Pago con Nequi"}
            {step === 3 && "⏳ Procesando..."}
            {step === 4 && "✅ Esperando confirmación"}
          </h5>
          <button
            className="btn-close"
            onClick={onClose}
            aria-label="Close"
            disabled={step === 3 || step === 4}
          ></button>
        </div>

        <div className="modal-body">
          {step === 1 && renderStep1()}
          {step === 2 && renderStep2()}
          {step === 3 && renderStep3()}
          {step === 4 && renderStep4()}
        </div>
      </div>
    </div>
  );
};

export default PaymentGatewayModal;