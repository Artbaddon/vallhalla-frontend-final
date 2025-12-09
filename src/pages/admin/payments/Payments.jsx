import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { paymentsAPI, ownersAPI } from "../../../services/api";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import jwtDecode from "jwt-decode";
import PaymentModal from "./PaymentModal";
import PaymentGatewayModal from "./PaymentGatewayModal";
import "./Payments.css";
import useFeatureAccess from "../../../hooks/useFeatureAccess";
import { useAuth } from "../../../contexts/AuthContext";

const Payments = () => {
  const { can: paymentsCan, roleKey } = useFeatureAccess("payments");
  const { user } = useAuth();
  const canView = paymentsCan.canView;
  const canCreate = paymentsCan.canCreate;
  const canEdit = paymentsCan.canEdit;
  const isAdminRole = roleKey === "ADMIN";
  const isOwnerRole = roleKey === "OWNER";

  // Debug: Log user info
  console.log("💰 Payments - Current user:", {
    userId: user?.userId || user?.User_id || user?.id,
    username: user?.username,
    roleKey,
    isAdmin: isAdminRole,
    isOwner: isOwnerRole,
    canView,
    canCreate,
    canEdit,
  });

  const [showModal, setShowModal] = useState(false);
  const [showGatewayModal, setShowGatewayModal] = useState(false);
  const [selectedPaymentToPay, setSelectedPaymentToPay] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const queryClient = useQueryClient();

  // Fetch payments data - use different endpoint based on role
  const {
    data: paymentsResponse,
    isLoading,
    error,
  } = useQuery(
    ["payments", user?.Owner_id, user?.userId],
    async () => {
      // Log full user and decoded token for debugging
      console.log("🔍 Full user object:", user);
      const token = localStorage.getItem("token");
      if (token) {
        try {
          const decoded = jwtDecode(token);
          console.log("🔑 Decoded token (ALL properties):", decoded);
          console.log("🔑 Token Owner_id:", decoded.Owner_id);
          console.log("🔑 Token userId:", decoded.userId);
          console.log("🔑 Token sub:", decoded.sub);
        } catch (err) {
          console.error("❌ Failed to decode token:", err);
        }
      }

      // If owner role, fetch only their payments
      if (isOwnerRole && !isAdminRole) {
        // IMPORTANT: Use Owner_id from token, NOT userId
        // userId is the user table ID, Owner_id is the owner table ID
        const ownerId = user?.Owner_id || user?.ownerId;
        console.log("🔍 Fetching payments for owner ID:", ownerId);
        console.log("🔍 User object:", {
          userId: user?.userId,
          Owner_id: user?.Owner_id,
        });

        if (!ownerId) {
          console.error("❌ Owner ID not found in user object:", user);
          throw new Error("Owner ID not found in token");
        }

        const response = await paymentsAPI.getByOwner(ownerId);
        console.log("✅ Payments response for owner:", response);
        return response;
      }

      // If admin, fetch all payments
      console.log("👑 Fetching all payments (admin)");
      return await paymentsAPI.getAll();
    },
    {
      enabled: Boolean(
        canView && (isAdminRole || (isOwnerRole && user?.Owner_id))
      ),
      onSuccess: (response) => {
        console.log("💰 Payments data received:", response?.data);
      },
      onError: (err) => {
        console.error("❌ Error fetching payments:", err);
        console.error("❌ Error details:", err.response?.data);
      },
    }
  );

  // Fetch owners for bulk creation - try getDetails first, fallback to getAll
  const shouldLoadOwners = canCreate && isAdminRole;
  const { data: ownersResponse } = useQuery(
    "owners",
    async () => {
      try {
        // Try getDetails first (returns more complete data)
        const detailsResult = await ownersAPI.getDetails();
        console.log("Owners getDetails result:", detailsResult);
        return { data: detailsResult };
      } catch (err) {
        console.log("getDetails failed, trying getAll:", err);
        // Fallback to getAll
        return await ownersAPI.getAll();
      }
    },
    {
      enabled: shouldLoadOwners,
      onSuccess: (data) => {
        console.log("Owners API response in Payments:", data);
        console.log("Owners data structure:", data?.data);
      },
      onError: (err) => {
        console.error("Error loading owners in Payments:", err);
      },
    }
  );

  // Fallback owners for testing when API is empty
  const fallbackOwners = useMemo(
    () => [
      { Owner_id: 1, Owner_first_name: "Juan", Owner_last_name: "Pérez" },
      { Owner_id: 2, Owner_first_name: "María", Owner_last_name: "García" },
      { Owner_id: 3, Owner_first_name: "Carlos", Owner_last_name: "López" },
      { Owner_id: 4, Owner_first_name: "Ana", Owner_last_name: "Martínez" },
      { Owner_id: 5, Owner_first_name: "Luis", Owner_last_name: "Rodríguez" },
    ],
    []
  );

  const owners = useMemo(() => {
    if (!canCreate) {
      return [];
    }

    if (shouldLoadOwners) {
      const ownersFromAPI = ownersResponse?.data || [];
      const resolvedOwners =
        ownersFromAPI.length > 0 ? ownersFromAPI : fallbackOwners;
      console.log(
        "Final owners array in Payments (admin path):",
        resolvedOwners
      );
      console.log("Using fallback owners?", ownersFromAPI?.length === 0);
      return resolvedOwners;
    }

    if (isOwnerRole) {
      const ownerSelf = {
        Owner_id: user?.userId ?? null,
        Owner_first_name: user?.username ?? "Mi",
        Owner_last_name: "Cuenta",
      };
      return ownerSelf.Owner_id != null ? [ownerSelf] : [];
    }

    return [];
  }, [
    canCreate,
    fallbackOwners,
    isOwnerRole,
    shouldLoadOwners,
    user?.userId,
    user?.username,
    ownersResponse?.data,
  ]);

  // Ensure payments is always an array
  const payments = Array.isArray(paymentsResponse?.data)
    ? paymentsResponse.data
    : [];

  // Status mapping functions
  const getStatusFromId = (statusId) => {
    const statusMap = {
      1: "pending",
      2: "completed",
      3: "rechazado",
      4: "anulado",
      5: "error",
    };
    return statusMap[statusId] || "pending";
  };

  // Mutations
  const createMutation = useMutation(paymentsAPI.create, {
    onSuccess: () => {
      queryClient.invalidateQueries("payments");
      toast.success(
        "Pago creado exitosamente - Propietario puede proceder a pagarlo"
      );
      setShowModal(false);
    },
    onError: (error) => {
      toast.error(error.response?.data?.message || "Error al crear pago");
    },
  });

  // Filter payments based on search term and status
  // Note: Owner filtering is now done at API level (getByOwner endpoint)
  const filteredPayments = payments.filter((payment) => {
    const ownerName = payment.owner_name || payment.ownerName || "";
    const referenceNumber =
      payment.Payment_reference_number || payment.referenceNumber || "";
    const description = payment.description || "";

    const matchesSearch =
      ownerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      referenceNumber.includes(searchTerm) ||
      description.toLowerCase().includes(searchTerm.toLowerCase());

    // Map backend status to frontend status
    const backendStatus = payment.Payment_Status_ID_FK || payment.status_id;
    const frontendStatus = getStatusFromId(backendStatus);
    const matchesStatus =
      statusFilter === "all" || frontendStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const handleCreate = () => {
    if (!canCreate) return;
    setShowModal(true);
  };

  const handleView = (payment) => {
    const statusId = payment.Payment_Status_ID_FK || payment.status_id;
    const status = getStatusFromId(statusId);
    const statusNames = {
      pending: "Pendiente",
      completed: "Completado",
      rechazado: "Rechazado",
      anulado: "Anulado",
      error: "Error",
    };

    Swal.fire({
      title: "Detalles del Pago",
      html: `
        <div class="text-start">
          <p><strong>Propietario:</strong> ${
            payment.owner_name || payment.ownerName || "N/A"
          }</p>
          <p><strong>Tipo:</strong> ${payment.payment_type || "N/A"}</p>
          <p><strong>Descripción:</strong> ${
            payment.description || "Sin descripción"
          }</p>
          <p><strong>Monto:</strong> $${(
            payment.Payment_total_payment ||
            payment.amount ||
            0
          ).toLocaleString()}</p>
          <p><strong>Estado:</strong> ${
            statusNames[status] || "Desconocido"
          }</p>
          <p><strong>Fecha:</strong> ${new Date(
            payment.Payment_date || payment.date || Date.now()
          ).toLocaleDateString()}</p>
          <p><strong>Método:</strong> ${
            payment.Payment_method || payment.paymentMethod || "N/A"
          }</p>
          <p><strong>Referencia:</strong> ${
            payment.Payment_reference_number || payment.referenceNumber || "N/A"
          }</p>
        </div>
      `,
      confirmButtonText: "Cerrar",
    });
  };

  const handlePayNow = (payment) => {
    // Verificar que el pago esté pendiente
    const statusId = payment.Payment_Status_ID_FK || payment.status_id || 1;
    if (statusId !== 1) {
      toast.error("Solo se pueden pagar facturas pendientes");
      return;
    }

    console.log("💳 Opening payment gateway for:", payment);
    setSelectedPaymentToPay(payment);
    setShowGatewayModal(true);
  };

  const handlePaymentSuccess = async (paymentData) => {
    try {
      console.log("✅ Datos recibidos del modal:", paymentData);

      // Validar que tenemos los datos necesarios
      if (!paymentData.customer_phone || !paymentData.customer_email) {
        throw new Error("Faltan datos de contacto");
      }

      // 1. Preparar datos para el endpoint /payment/pay
      const payData = {
        payment_id: paymentData.payment_id || paymentData.Payment_id,
        customer_email: paymentData.customer_email,
        customer_phone: paymentData.customer_phone.replace(/\D/g, ""), // Solo números
      };

      console.log("📤 Enviando a /payment/pay:", payData);

      // 2. Llamar al endpoint de pago
      const paymentResponse = await paymentsAPI.pay(payData);
      console.log("📥 Respuesta COMPLETA del pago:", paymentResponse);

      // 3. Obtener la referencia para el check
      // Según tu estructura: data: {reference: 'PAY_1765231471082_Y0NN962P9', ...}
      let referenceForCheck =
        paymentResponse.data?.reference ||
        paymentData.Payment_reference_number ||
        paymentData.referenceNumber;

      console.log("🔍 Referencia para check:", referenceForCheck);
      console.log("🔍 Datos completos de response.data:", paymentResponse.data);

      if (!referenceForCheck) {
        throw new Error("No se pudo obtener la referencia del pago");
      }

      // 4. Mostrar mensaje de éxito inicial
      Swal.fire({
        icon: "success",
        title: "¡Solicitud enviada!",
        html: `
        <div style="text-align: left;">
          <p>✅ ${
            paymentResponse.message ||
            "La solicitud de pago ha sido enviada a Wompi."
          }</p>
          <div class="alert alert-success mt-3">
            <p class="mb-1"><strong>Referencia:</strong> ${referenceForCheck}</p>
            <p class="mb-1"><strong>Monto:</strong> ${formatCurrency(
              paymentResponse.data?.amount || paymentData.amount
            )}</p>
            <p class="mb-0"><strong>Método:</strong> Nequi</p>
          </div>
          <p class="text-muted small mt-2">
            <i class="bi bi-info-circle me-1"></i>
            Verifica la app de Nequi para autorizar el pago.
          </p>
        </div>
      `,
        confirmButtonText: "Continuar",
        confirmButtonColor: "#28a745",
        showCancelButton: true,
        cancelButtonText: "Cerrar",
      }).then((result) => {
        if (result.isConfirmed) {
          // Iniciar polling automático
          startPollingCheck(referenceForCheck, paymentData, paymentResponse);
        } else {
          // Solo cerrar modal
          setShowGatewayModal(false);
          setSelectedPaymentToPay(null);
          queryClient.invalidateQueries("payments");
        }
      });
    } catch (error) {
      console.error("❌ Error en handlePaymentSuccess:", error);

      Swal.fire({
        icon: "error",
        title: "Error en el pago",
        html: `
        <div style="text-align: left;">
          <p>❌ ${
            error.response?.data?.message ||
            error.message ||
            "Error al procesar la solicitud de pago"
          }</p>
        </div>
      `,
        confirmButtonText: "Reintentar",
        confirmButtonColor: "#dc3545",
      }).then((result) => {
        if (result.isConfirmed) {
          setShowGatewayModal(true);
        } else {
          setShowGatewayModal(false);
          setSelectedPaymentToPay(null);
        }
      });
    }
  };

  // Función para iniciar polling después de confirmación
  // Función para iniciar polling después de confirmación - VERSIÓN CORREGIDA
  const startPollingCheck = async (reference, paymentData, paymentResponse) => {
    console.log("🔄 Iniciando polling para referencia:", reference);

    // Mostrar modal de "verificando"
    Swal.fire({
      title: "Verificando estado...",
      html: `
      <div class="text-center">
        <div class="spinner-border text-primary mb-3" role="status">
          <span class="visually-hidden">Loading...</span>
        </div>
        <p>Verificando el estado del pago...</p>
        <p class="text-muted small">Referencia: ${reference}</p>
        <div class="progress mt-3" style="height: 6px;">
          <div class="progress-bar progress-bar-striped progress-bar-animated" 
               style="width: 10%" id="polling-progress"></div>
        </div>
        <p id="polling-status" class="small text-muted mt-2">Iniciando verificación...</p>
      </div>
    `,
      showConfirmButton: false,
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => {
        // Actualizar progreso visual
        let progress = 10;
        const progressInterval = setInterval(() => {
          progress = Math.min(progress + 2, 90);
          const progressBar = document.getElementById("polling-progress");
          if (progressBar) {
            progressBar.style.width = `${progress}%`;
          }
        }, 1000);

        Swal.getPopup().dataset.intervalId = progressInterval;
      },
      willClose: () => {
        const intervalId = Swal.getPopup().dataset.intervalId;
        if (intervalId) clearInterval(intervalId);
      },
    });

    // Hacer polling
    const pollResult = await pollPaymentStatus(reference);

    // Cerrar modal de progreso
    Swal.close();

    // Manejar resultado
    if (pollResult.success) {
      // ÉXITO - Cerrar modal de pago
      setShowGatewayModal(false);
      setSelectedPaymentToPay(null);
      queryClient.invalidateQueries("payments");

      Swal.fire({
        icon: "success",
        title: "¡Pago Verificado!",
        html: `
        <div style="text-align: left;">
          <p>✅ <strong>Pago verificado como exitoso</strong></p>
          <div class="alert alert-success mt-3">
            <p class="mb-1"><strong>Referencia:</strong> ${reference}</p>
            <p class="mb-1"><strong>Estado:</strong> ${pollResult.status}</p>
            <p class="mb-0"><strong>Monto:</strong> ${formatCurrency(
              paymentResponse.data?.amount || paymentData.amount
            )}</p>
          </div>
          <p class="text-muted small mt-2">
            El estado se actualizará automáticamente en el sistema.
          </p>
        </div>
      `,
        confirmButtonText: "Aceptar",
        confirmButtonColor: "#28a745",
      });

      toast.success("¡Pago verificado exitosamente!");
    } else {
      // FALLO
      let message = "No se pudo verificar el estado final del pago.";
      let details = "";
      let icon = "warning";
      let title = "Verificación incompleta";
      let alertClass = "alert-info";

      if (pollResult.reason === "rejected") {
        message = "El pago fue rechazado.";
        details = pollResult.status ? `Estado: ${pollResult.status}` : "";
        icon = "error";
        title = "Pago Rechazado";
        alertClass = "alert-danger";
      } else if (pollResult.reason === "timeout") {
        message = "Tiempo de espera agotado.";
        details = "El pago podría estar pendiente. Revisa la app de Nequi.";
      } else if (pollResult.reason === "error") {
        message = "Error al verificar el estado.";
        details = pollResult.error || "";
      }

      // Configurar Swal basado en el tipo de error
      const swalConfig = {
        icon,
        title,
        html: `
        <div style="text-align: left;">
          <p>${icon === "error" ? "❌" : "⚠️"} ${message}</p>
          ${details ? `<p class="small text-muted">${details}</p>` : ""}
          <div class="alert ${alertClass} mt-3">
            <p class="mb-1"><strong>Referencia:</strong> ${reference}</p>
            <p class="mb-0">${
              icon === "error"
                ? "El pago no pudo ser procesado."
                : "El webhook actualizará el estado cuando se complete la transacción."
            }</p>
          </div>
        </div>
      `,
        confirmButtonText: "Entendido",
        confirmButtonColor: icon === "error" ? "#dc3545" : "#ffc107",
      };

      // Solo mostrar opciones adicionales si NO es rechazado
      if (pollResult.reason !== "rejected") {
        swalConfig.showCancelButton = true;
        swalConfig.cancelButtonText = "Cerrar";
        swalConfig.showDenyButton = true;
        swalConfig.denyButtonText = "Verificar de nuevo";
        swalConfig.denyButtonColor = "#6c757d";
      }

      Swal.fire(swalConfig).then((result) => {
        if (result.isDenied) {
          // Reintentar verificación
          startPollingCheck(reference, paymentData, paymentResponse);
        } else if (result.isConfirmed && pollResult.reason !== "rejected") {
          // Solo mantener modal abierto si NO es rechazado
          setShowGatewayModal(true);
        } else {
          // Cerrar todo (rejected o usuario hace clic en Cerrar/Entendido)
          setShowGatewayModal(false);
          setSelectedPaymentToPay(null);
          queryClient.invalidateQueries("payments");
        }
      });
    }
  };

  // Función para hacer polling usando la REFERENCIA
  const pollPaymentStatus = async (reference) => {
    let attempts = 0;
    const maxAttempts = 15;
    const interval = 4000; // 4 segundos

    console.log(`🔄 Iniciando polling para referencia: ${reference}`);

    while (attempts < maxAttempts) {
      attempts++;
      console.log(
        `🔍 Intento ${attempts}/${maxAttempts} - Referencia: ${reference}`
      );

      try {
        // Actualizar UI si está visible
        const pollingStatus = document.getElementById("polling-status");
        if (pollingStatus) {
          pollingStatus.textContent = `Verificando... Intento ${attempts} de ${maxAttempts}`;
        }

        // Llamar al endpoint de check CON LA REFERENCIA
        const response = await paymentsAPI.check(reference);
        console.log(`📊 Respuesta de check (${reference}):`, response);

        // Parsear la respuesta
        let status;
        let statusData;

        // Si es objeto con estructura {success: true, data: {...}}
        if (response.success && response.data) {
          statusData = response.data;
          status =
            response.data.status ||
            response.data.payment_status ||
            response.data.Payment_Status_ID_FK;
        }
        // Si es el objeto directo del pago
        else if (response.Payment_Status_ID_FK || response.status) {
          statusData = response;
          status = response.Payment_Status_ID_FK || response.status;
        }
        // Si es string o número
        else if (typeof response === "string" || typeof response === "number") {
          status = response;
          statusData = { status: response };
        }

        console.log(`📊 Estado parseado:`, status);

        // Estados aprobados
        if (
          status === "approved" ||
          status === "APPROVED" ||
          status === "completed" ||
          status === "COMPLETED" ||
          status === "PAID" ||
          status === "paid" ||
          status === 2 ||
          status === "2"
        ) {
          console.log("✅ Pago APROBADO");
          return {
            success: true,
            status,
            data: statusData,
          };
        }

        // Estados rechazados
        if (
          status === "rejected" ||
          status === "REJECTED" ||
          status === "failed" ||
          status === "FAILED" ||
          status === "declined" ||
          status === "DECLINED" ||
          status === 3 ||
          status === "3"
        ) {
          console.log("❌ Pago RECHAZADO");
          return {
            success: false,
            status,
            reason: "rejected",
            data: statusData,
          };
        }

        // Estado pendiente
        if (
          status === "pending" ||
          status === "PENDING" ||
          status === 1 ||
          status === "1"
        ) {
          console.log("⏳ Pago PENDIENTE, esperando...");
          await new Promise((resolve) => setTimeout(resolve, interval));
          continue;
        }

        // Si no reconocemos el estado, asumir pendiente
        console.log("❓ Estado no reconocido:", status, "- Esperando...");
        await new Promise((resolve) => setTimeout(resolve, interval));
      } catch (error) {
        console.error(`⚠️ Error en check attempt ${attempts}:`, error);

        // Si es 404, la referencia puede no existir todavía
        if (error.response?.status === 404 && attempts < 5) {
          console.log("🔍 Referencia no encontrada aún, esperando...");
          await new Promise((resolve) => setTimeout(resolve, interval));
          continue;
        }

        // Si es otro error, continuar polling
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

  // Función para formatear moneda
  const formatCurrency = (amount) => {
    if (!amount) return "$0";
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount)) return "$0";

    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 0,
    }).format(numAmount);
  };

  const handleSubmit = async (formData) => {
    if (!canCreate) return;

    if (formData.owner_id === "all") {
      // Bulk creation for all owners
      if (!owners.length) {
        toast.error("No hay propietarios disponibles para crear pagos.");
        return;
      }
      let successCount = 0;
      let failCount = 0;
      for (const owner of owners) {
        try {
          await paymentsAPI.create({ ...formData, owner_id: owner.Owner_id });
          successCount++;
        } catch (err) {
          failCount++;
          console.error(
            "Error creating payment for owner",
            owner.Owner_id,
            err
          );
        }
      }
      queryClient.invalidateQueries("payments");
      setShowModal(false);
      toast.success(`Pagos creados: ${successCount}, fallidos: ${failCount}`);
    } else {
      // Single owner
      createMutation.mutate(formData);
    }
  };

  const getStatusBadge = (payment) => {
    const statusId = payment.Payment_Status_ID_FK || payment.status_id;
    const status = getStatusFromId(statusId);

    const statusConfig = {
      pending: { class: "bg-warning", text: "Pendiente" },
      completed: { class: "bg-success", text: "Completado" },
      rechazado: { class: "bg-danger", text: "Rechazado" },
      anulado: { class: "bg-secondary", text: "Anulado" },
      error: { class: "bg-dark", text: "Error" },
    };

    const config = statusConfig[status] || {
      class: "bg-secondary",
      text: "Desconocido",
    };

    return <span className={`badge ${config.class}`}>{config.text}</span>;
  };

  if (error) {
    return (
      <div className="alert alert-danger" role="alert">
        Error al cargar los pagos: {error.message}
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="alert alert-warning" role="alert">
        No tienes permisos para visualizar esta sección.
      </div>
    );
  }

  return (
    <div className="payments-page">
      <div className="page-header">
        <div className="header-content">
          <h1>
            {isOwnerRole && !isAdminRole ? "Mis Pagos" : "Gestión de Pagos"}
          </h1>
          <p className="text-muted">
            {isOwnerRole && !isAdminRole
              ? "Consulte los pagos asignados a su cuenta"
              : "Administre los pagos y transacciones del conjunto"}
          </p>
        </div>
        {canCreate && isAdminRole && (
          <button
            className="btn btn-outline-primary"
            onClick={handleCreate}
            disabled={isLoading}
          >
            <i className="bi bi-plus-lg"></i> Crear Pago
          </button>
        )}
      </div>

      {/* Search and Filters */}
      <div className="filters-section">
        <div className="row">
          <div className="col-md-6">
            <div className="input-group">
              <span className="input-group-text">
                <i className="bi bi-search"></i>
              </span>
              <input
                type="text"
                className="form-control"
                placeholder="Buscar pagos..."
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
              <option value="pending">Pendiente</option>
              <option value="completed">Completado</option>
              <option value="failed">Fallido</option>
              <option value="cancelled">Cancelado</option>
            </select>
          </div>
          <div className="col-md-3">
            <div className="stat-item">
              <span className="stat-label">Total:</span>
              <span className="stat-value">
                $
                {payments
                  .reduce((sum, p) => {
                    // Obtener el valor como número
                    const amount = parseFloat(
                      p.Payment_total_payment || p.amount || 0
                    );
                    // Sumar solo si es un número válido
                    return sum + (isNaN(amount) ? 0 : amount);
                  }, 0)
                  .toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Payments Table */}
      <div className="table-container">
        <div className="table-header">
          <h3>Lista de Pagos</h3>
          <span className="badge bg-primary">
            {filteredPayments.length} pagos
          </span>
        </div>

        {isLoading ? (
          <div className="loading-container">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Cargando...</span>
            </div>
            <p>Cargando pagos...</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Propietario</th>
                  <th>Descripción</th>
                  <th>Monto</th>
                  <th>Estado</th>
                  <th>Fecha</th>
                  <th>Método</th>
                  <th>Referencia</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="text-center text-muted py-4">
                      {searchTerm || statusFilter !== "all"
                        ? "No se encontraron pagos con ese criterio"
                        : isOwnerRole && !isAdminRole
                        ? "📋 No tienes pagos asignados actualmente"
                        : "No hay pagos registrados"}
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((payment) => (
                    <tr key={payment.payment_id || payment.id}>
                      <td>
                        {payment.owner_name || payment.ownerName || "N/A"}
                      </td>
                      <td>
                        <>
                          {payment.description || "Sin descripción"}
                          {payment.payment_type && (
                            <>
                              <br />
                              <small className="text-muted">
                                ({payment.payment_type})
                              </small>
                            </>
                          )}
                        </>
                      </td>
                      <td>
                        $
                        {(
                          payment.Payment_total_payment ||
                          payment.amount ||
                          0
                        ).toLocaleString()}
                      </td>
                      <td>{getStatusBadge(payment)}</td>
                      <td>
                        {new Date(
                          payment.Payment_date || payment.date || Date.now()
                        ).toLocaleDateString()}
                      </td>
                      <td>
                        {payment.Payment_method ||
                          payment.paymentMethod ||
                          "N/A"}
                      </td>
                      <td>
                        {payment.Payment_reference_number ||
                          payment.referenceNumber ||
                          "N/A"}
                      </td>
                      <td>
                        <div className="btn-group" role="group">
                          {/* Botón Ver detalles - para todos */}
                          <button
                            type="button"
                            className="btn btn-outline-primary btn-sm"
                            onClick={() => handleView(payment)}
                            title="Ver detalles"
                          >
                            <i className="bi bi-eye"></i>
                          </button>

                          {/* Botón Pagar Ahora - solo para owners con pagos pendientes */}
                          {isOwnerRole &&
                            !isAdminRole &&
                            (payment.Payment_Status_ID_FK === 1 ||
                              payment.status_id === 1) && (
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                onClick={() => handlePayNow(payment)}
                                title="Pagar ahora"
                              >
                                <i className="bi bi-credit-card me-1"></i>
                                Pagar
                              </button>
                            )}

                          {/* Botón Cambiar estado - solo para admin */}
                          {canEdit && isAdminRole && (
                            <button
                              type="button"
                              className="btn btn-outline-warning btn-sm"
                              onClick={() => handleChangeStatus(payment)}
                              title="Cambiar estado"
                            >
                              <i className="bi bi-arrow-repeat"></i>
                            </button>
                          )}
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

      {/* Payment Modal */}
      <PaymentModal
        show={showModal && canCreate}
        onHide={() => {
          setShowModal(false);
        }}
        onSubmit={handleSubmit}
        payment={null}
        isLoading={createMutation.isLoading}
        owners={owners}
        allowBulk={shouldLoadOwners}
        isOwnerRole={isOwnerRole}
      />

      {/* Payment Gateway Modal - for owners to pay */}
      {showGatewayModal && selectedPaymentToPay && (
        <PaymentGatewayModal
          show={showGatewayModal}
          payment={selectedPaymentToPay}
          onClose={() => {
            setShowGatewayModal(false);
            setSelectedPaymentToPay(null);
          }}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}
    </div>
  );
};

export default Payments;
