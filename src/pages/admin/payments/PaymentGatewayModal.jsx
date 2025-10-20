import React, { useState } from 'react';
import './PaymentGatewayModal.css';

const PaymentGatewayModal = ({ show, payment, onClose, onPaymentSuccess }) => {
  const [step, setStep] = useState(1); // 1: Detalles, 2: Formulario, 3: Procesando, 4: Resultado
  const [paymentMethod, setPaymentMethod] = useState('credit_card');
  const [formData, setFormData] = useState({
    cardNumber: '',
    cardHolder: '',
    expiryDate: '',
    cvv: '',
    email: '',
    phone: ''
  });

  if (!show) return null;

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0
    }).format(amount);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    let formattedValue = value;

    // Format card number (add spaces every 4 digits)
    if (name === 'cardNumber') {
      formattedValue = value.replace(/\s/g, '').replace(/(\d{4})/g, '$1 ').trim();
      if (formattedValue.length > 19) formattedValue = formattedValue.slice(0, 19);
    }

    // Format expiry date (MM/YY)
    if (name === 'expiryDate') {
      formattedValue = value.replace(/\D/g, '');
      if (formattedValue.length >= 2) {
        formattedValue = formattedValue.slice(0, 2) + '/' + formattedValue.slice(2, 4);
      }
      if (formattedValue.length > 5) formattedValue = formattedValue.slice(0, 5);
    }

    // Format CVV (only numbers, max 4)
    if (name === 'cvv') {
      formattedValue = value.replace(/\D/g, '').slice(0, 4);
    }

    setFormData(prev => ({ ...prev, [name]: formattedValue }));
  };

  const validateForm = () => {
    if (paymentMethod === 'credit_card') {
      const cardNumberClean = formData.cardNumber.replace(/\s/g, '');
      if (cardNumberClean.length < 15 || cardNumberClean.length > 16) {
        alert('Número de tarjeta inválido');
        return false;
      }
      if (!formData.cardHolder.trim()) {
        alert('Ingrese el nombre del titular');
        return false;
      }
      if (formData.expiryDate.length !== 5) {
        alert('Fecha de vencimiento inválida (MM/YY)');
        return false;
      }
      if (formData.cvv.length < 3) {
        alert('CVV inválido');
        return false;
      }
    }
    if (!formData.email.includes('@')) {
      alert('Email inválido');
      return false;
    }
    return true;
  };

  const handlePayment = async () => {
    if (!validateForm()) return;

    setStep(3); // Procesando

    // Simular procesamiento de pago (2-4 segundos)
    const processingTime = 2000 + Math.random() * 2000;
    
    await new Promise(resolve => setTimeout(resolve, processingTime));

    // Simular éxito aleatorio (90% éxito para demo)
    const success = Math.random() > 0.1;

    setStep(4);

    if (success) {
      // Esperar 2 segundos antes de notificar éxito
      setTimeout(() => {
        onPaymentSuccess(payment);
      }, 2000);
    }
  };

  const renderStep1 = () => (
    <div className="payment-details">
      <div className="gateway-header">
        <img 
          src="https://www.payulatam.com/wp-content/themes/payu-latam/assets/img/logo-payu.svg" 
          alt="PayU Latam" 
          className="gateway-logo"
          onError={(e) => {
            e.target.style.display = 'none';
            e.target.nextSibling.style.display = 'block';
          }}
        />
        <div className="gateway-logo-fallback" style={{ display: 'none' }}>
          <h2 className="text-success">💳 PayU Latam</h2>
        </div>
        <p className="text-muted">Pasarela de Pago Segura</p>
      </div>

      <div className="payment-summary">
        <h5>Resumen de Pago</h5>
        <div className="summary-item">
          <span>Descripción:</span>
          <strong>{payment.description || 'Pago de cuota'}</strong>
        </div>
        <div className="summary-item">
          <span>Referencia:</span>
          <strong>{payment.Payment_reference_number || payment.referenceNumber}</strong>
        </div>
        <div className="summary-item">
          <span>Fecha límite:</span>
          <strong>{new Date(payment.Payment_date || payment.date).toLocaleDateString('es-ES')}</strong>
        </div>
        <div className="summary-item total">
          <span>Total a pagar:</span>
          <strong className="text-success">{formatCurrency(payment.Payment_total_payment || payment.amount)}</strong>
        </div>
      </div>

      <div className="text-center mt-4">
        <button className="btn btn-success btn-lg" onClick={() => setStep(2)}>
          Continuar al Pago
          <i className="bi bi-arrow-right ms-2"></i>
        </button>
      </div>
    </div>
  );

  const renderStep2 = () => (
    <div className="payment-form">
      <div className="gateway-header mb-4">
        <h4>💳 Información de Pago</h4>
        <p className="text-muted">Ingrese los datos de su método de pago</p>
      </div>

      {/* Payment Method Selection */}
      <div className="payment-methods mb-4">
        <div className="form-check form-check-inline">
          <input
            className="form-check-input"
            type="radio"
            name="paymentMethod"
            id="creditCard"
            value="credit_card"
            checked={paymentMethod === 'credit_card'}
            onChange={(e) => setPaymentMethod(e.target.value)}
          />
          <label className="form-check-label" htmlFor="creditCard">
            <i className="bi bi-credit-card me-1"></i>
            Tarjeta de Crédito
          </label>
        </div>
        <div className="form-check form-check-inline">
          <input
            className="form-check-input"
            type="radio"
            name="paymentMethod"
            id="pse"
            value="pse"
            checked={paymentMethod === 'pse'}
            onChange={(e) => setPaymentMethod(e.target.value)}
          />
          <label className="form-check-label" htmlFor="pse">
            <i className="bi bi-bank me-1"></i>
            PSE
          </label>
        </div>
        <div className="form-check form-check-inline">
          <input
            className="form-check-input"
            type="radio"
            name="paymentMethod"
            id="cash"
            value="cash"
            checked={paymentMethod === 'cash'}
            onChange={(e) => setPaymentMethod(e.target.value)}
          />
          <label className="form-check-label" htmlFor="cash">
            <i className="bi bi-cash me-1"></i>
            Efectivo
          </label>
        </div>
      </div>

      {/* Card Payment Form */}
      {paymentMethod === 'credit_card' && (
        <div className="card-form">
          <div className="mb-3">
            <label className="form-label">Número de Tarjeta</label>
            <input
              type="text"
              className="form-control"
              name="cardNumber"
              placeholder="1234 5678 9012 3456"
              value={formData.cardNumber}
              onChange={handleInputChange}
              maxLength="19"
            />
          </div>
          <div className="mb-3">
            <label className="form-label">Nombre del Titular</label>
            <input
              type="text"
              className="form-control"
              name="cardHolder"
              placeholder="NOMBRE APELLIDO"
              value={formData.cardHolder}
              onChange={handleInputChange}
              style={{ textTransform: 'uppercase' }}
            />
          </div>
          <div className="row">
            <div className="col-md-6 mb-3">
              <label className="form-label">Fecha de Vencimiento</label>
              <input
                type="text"
                className="form-control"
                name="expiryDate"
                placeholder="MM/YY"
                value={formData.expiryDate}
                onChange={handleInputChange}
                maxLength="5"
              />
            </div>
            <div className="col-md-6 mb-3">
              <label className="form-label">CVV</label>
              <input
                type="text"
                className="form-control"
                name="cvv"
                placeholder="123"
                value={formData.cvv}
                onChange={handleInputChange}
                maxLength="4"
              />
            </div>
          </div>
        </div>
      )}

      {/* PSE Form */}
      {paymentMethod === 'pse' && (
        <div className="pse-form">
          <div className="alert alert-info">
            <i className="bi bi-info-circle me-2"></i>
            Será redirigido al portal de su banco para completar el pago
          </div>
          <div className="mb-3">
            <label className="form-label">Tipo de Persona</label>
            <select className="form-select">
              <option value="natural">Persona Natural</option>
              <option value="juridica">Persona Jurídica</option>
            </select>
          </div>
          <div className="mb-3">
            <label className="form-label">Banco</label>
            <select className="form-select">
              <option value="">Seleccione su banco</option>
              <option value="bancolombia">Bancolombia</option>
              <option value="davivienda">Davivienda</option>
              <option value="bbva">BBVA</option>
              <option value="avvillas">Banco AV Villas</option>
            </select>
          </div>
        </div>
      )}

      {/* Cash Payment Form */}
      {paymentMethod === 'cash' && (
        <div className="cash-form">
          <div className="alert alert-warning">
            <i className="bi bi-exclamation-triangle me-2"></i>
            Recibirá un código de pago para realizar en puntos autorizados
          </div>
          <div className="mb-3">
            <label className="form-label">Punto de Pago</label>
            <select className="form-select">
              <option value="">Seleccione</option>
              <option value="efecty">Efecty</option>
              <option value="baloto">Baloto</option>
              <option value="su_red">Su Red</option>
            </select>
          </div>
        </div>
      )}

      {/* Contact Information */}
      <div className="contact-info mt-4">
        <h6>Información de Contacto</h6>
        <div className="mb-3">
          <label className="form-label">Email</label>
          <input
            type="email"
            className="form-control"
            name="email"
            placeholder="correo@ejemplo.com"
            value={formData.email}
            onChange={handleInputChange}
          />
        </div>
        <div className="mb-3">
          <label className="form-label">Teléfono</label>
          <input
            type="tel"
            className="form-control"
            name="phone"
            placeholder="300 123 4567"
            value={formData.phone}
            onChange={handleInputChange}
          />
        </div>
      </div>

      <div className="d-flex justify-content-between mt-4">
        <button className="btn btn-outline-secondary" onClick={() => setStep(1)}>
          <i className="bi bi-arrow-left me-2"></i>
          Volver
        </button>
        <button className="btn btn-success" onClick={handlePayment}>
          Pagar {formatCurrency(payment.Payment_total_payment || payment.amount)}
          <i className="bi bi-lock-fill ms-2"></i>
        </button>
      </div>
    </div>
  );

  const renderStep3 = () => (
    <div className="processing-payment text-center py-5">
      <div className="spinner-border text-success mb-4" style={{ width: '4rem', height: '4rem' }}>
        <span className="visually-hidden">Procesando...</span>
      </div>
      <h4>Procesando tu pago...</h4>
      <p className="text-muted">Por favor espera, esto puede tomar unos segundos</p>
      <div className="progress mt-4" style={{ height: '8px' }}>
        <div 
          className="progress-bar progress-bar-striped progress-bar-animated bg-success" 
          style={{ width: '100%' }}
        ></div>
      </div>
      <p className="text-muted mt-3">
        <i className="bi bi-shield-check me-2"></i>
        Conexión segura verificada
      </p>
    </div>
  );

  const renderStep4 = () => {
    const success = Math.random() > 0.1; // 90% success for demo
    
    return (
      <div className={`payment-result text-center py-5 ${success ? 'success' : 'failed'}`}>
        {success ? (
          <>
            <div className="result-icon mb-4">
              <i className="bi bi-check-circle-fill text-success" style={{ fontSize: '5rem' }}></i>
            </div>
            <h3 className="text-success mb-3">¡Pago Exitoso!</h3>
            <p className="lead">Tu pago ha sido procesado correctamente</p>
            <div className="transaction-details mt-4 p-4 bg-light rounded">
              <div className="detail-row">
                <span>Número de Transacción:</span>
                <strong>TRX-{Date.now()}</strong>
              </div>
              <div className="detail-row">
                <span>Monto Pagado:</span>
                <strong className="text-success">{formatCurrency(payment.Payment_total_payment || payment.amount)}</strong>
              </div>
              <div className="detail-row">
                <span>Fecha:</span>
                <strong>{new Date().toLocaleString('es-ES')}</strong>
              </div>
              <div className="detail-row">
                <span>Método:</span>
                <strong>
                  {paymentMethod === 'credit_card' && '💳 Tarjeta de Crédito'}
                  {paymentMethod === 'pse' && '🏦 PSE'}
                  {paymentMethod === 'cash' && '💵 Efectivo'}
                </strong>
              </div>
            </div>
            <p className="text-muted mt-3">
              <i className="bi bi-envelope me-2"></i>
              Recibirás un comprobante por correo electrónico
            </p>
          </>
        ) : (
          <>
            <div className="result-icon mb-4">
              <i className="bi bi-x-circle-fill text-danger" style={{ fontSize: '5rem' }}></i>
            </div>
            <h3 className="text-danger mb-3">Pago Rechazado</h3>
            <p className="lead">No pudimos procesar tu pago</p>
            <div className="alert alert-danger mt-4">
              <strong>Razón:</strong> Fondos insuficientes o error en los datos
            </div>
            <button className="btn btn-primary mt-3" onClick={() => setStep(2)}>
              <i className="bi bi-arrow-repeat me-2"></i>
              Intentar Nuevamente
            </button>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="payment-gateway-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h5 className="modal-title">
            {step === 1 && '📝 Detalles del Pago'}
            {step === 2 && '💳 Método de Pago'}
            {step === 3 && '⏳ Procesando...'}
            {step === 4 && '✅ Resultado'}
          </h5>
          {step !== 3 && (
            <button className="btn-close" onClick={onClose} aria-label="Close"></button>
          )}
        </div>

        <div className="modal-body">
          {step === 1 && renderStep1()}
          {step === 2 && renderStep2()}
          {step === 3 && renderStep3()}
          {step === 4 && renderStep4()}
        </div>

        {step === 4 && (
          <div className="modal-footer">
            <button className="btn btn-primary" onClick={onClose}>
              Cerrar
            </button>
          </div>
        )}

        <div className="security-badges text-center py-2 border-top">
          <small className="text-muted">
            <i className="bi bi-shield-check me-1"></i>
            Pago seguro SSL
            <span className="mx-2">•</span>
            <i className="bi bi-lock-fill me-1"></i>
            Encriptación 256-bit
            <span className="mx-2">•</span>
            <i className="bi bi-patch-check me-1"></i>
            PCI DSS Certified
          </small>
        </div>
      </div>
    </div>
  );
};

export default PaymentGatewayModal;
