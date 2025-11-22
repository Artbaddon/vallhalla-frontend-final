import React, { useState, useEffect } from 'react';
import { surveyAPI } from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import SurveyModal from './SurveyModal';
import SurveyResponseModal from './SurveyResponseModal';
import SurveyResultsModal from './SurveyResultsModal';
import './Surveys.css';

const Surveys = () => {
  const { user } = useAuth();
  const isAdmin = user?.roleName === 'Administrador' || user?.roleId === 1;
  
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showResponseModal, setShowResponseModal] = useState(false);
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [editingSurvey, setEditingSurvey] = useState(null);
  const [modalMode, setModalMode] = useState('create');
  const [answeredSurveys, setAnsweredSurveys] = useState(new Set());

  const normalizeSurveyId = (value) => {
    if (value == null) return null;
    const numeric = Number(value);
    return Number.isNaN(numeric) ? String(value) : numeric;
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const response = await surveyAPI.getAll();
      
      let surveysData = response.data || response || [];
      
      // Filter surveys based on user role
      if (!isAdmin) {
        surveysData = surveysData.filter((survey) => survey.status === 'active');

        const answeredSet = new Set();
        try {
          const answeredResponse = await surveyAPI.getMyAnsweredSurveys();
          const answeredList = Array.isArray(answeredResponse?.data)
            ? answeredResponse.data
            : Array.isArray(answeredResponse)
              ? answeredResponse
              : [];

          answeredList.forEach((item) => {
            const answeredId =
              item.survey_id ??
              item.Survey_id ??
              item.id ??
              item.surveyId;
            const normalizedId = normalizeSurveyId(answeredId);
            if (normalizedId != null) {
              answeredSet.add(normalizedId);
            }
          });
        } catch (err) {
          if (err?.response?.status !== 404) {
            console.error('Error loading answered surveys:', err);
          }
        }

        setAnsweredSurveys(answeredSet);
      } else {
        setAnsweredSurveys(new Set());
      }
      
      setSurveys(surveysData);
    } catch (err) {
      console.error('Error loading surveys:', err);
      setError('Error al cargar las encuestas');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = () => {
    setEditingSurvey(null);
    setModalMode('create');
    setShowModal(true);
  };

  const handleEdit = (survey) => {
    setEditingSurvey(survey);
    setModalMode('edit');
    setShowModal(true);
  };

  const handleView = (survey) => {
    setEditingSurvey(survey);
    if (isAdmin) {
      // Admin uses SurveyModal in view mode
      setModalMode('view');
      setShowModal(true);
    } else {
      // Users see the response modal (they can respond directly)
      setShowResponseModal(true);
    }
  };

  const handleDelete = async (survey) => {
    if (window.confirm('¿Está seguro de que desea eliminar esta encuesta?')) {
      try {
        await surveyAPI.delete(survey.survey_id);
        loadData();
      } catch (err) {
        console.error('Error deleting survey:', err);
        alert('Error al eliminar la encuesta');
      }
    }
  };

  const handleFinalize = async (survey) => {
    if (window.confirm('¿Está seguro de que desea finalizar esta encuesta?')) {
      try {
        await surveyAPI.update(survey.survey_id, { 
          title: survey.title,
          status: 'closed' 
        });
        loadData();
      } catch (err) {
        console.error('Error finalizing survey:', err);
        alert('Error al finalizar la encuesta');
      }
    }
  };

  const handleRespond = async (survey) => {
    // Check if user has already answered
    const surveyKey = normalizeSurveyId(survey.survey_id);

    if (surveyKey != null && answeredSurveys.has(surveyKey)) {
      alert('Ya has respondido esta encuesta. Solo puedes responder una vez.');
      return;
    }
    
    // Double-check with API
    try {
      const hasAnswered = await surveyAPI.checkIfAnswered(survey.survey_id);
      if (hasAnswered) {
        alert('Ya has respondido esta encuesta. Solo puedes responder una vez.');
        if (surveyKey != null) {
          setAnsweredSurveys((prev) => {
            const next = new Set(prev);
            next.add(surveyKey);
            return next;
          });
        }
        return;
      }
    } catch (err) {
      console.error('Error checking survey status:', err);
    }
    
    setEditingSurvey(survey);
    setShowResponseModal(true);
  };

  const handleViewResults = (survey) => {
    setEditingSurvey(survey);
    setShowResultsModal(true);
  };

  const handleResponseSubmit = async (surveyId, answers) => {
    try {
      console.log('📤 Submitting survey response with answers:', answers);
      
      // Check one more time before submitting
      if (answers.length > 0) {
        const hasAnswered = await surveyAPI.checkIfAnswered(surveyId);
        if (hasAnswered) {
          alert('Ya has respondido esta encuesta. Solo puedes responder una vez.');
          setShowResponseModal(false);
          loadData();
          return;
        }
      }
      
      // answers already formatted as array of {question_id, value}
      await surveyAPI.submitAnswer(surveyId, answers);
      
      // Mark survey as answered
      const normalizedId = normalizeSurveyId(surveyId);
      if (normalizedId != null) {
        setAnsweredSurveys((prev) => {
          const next = new Set(prev);
          next.add(normalizedId);
          return next;
        });
      }
      
      alert('¡Respuesta enviada exitosamente!');
      setShowResponseModal(false);
      loadData(); // Reload to update pending surveys
    } catch (err) {
      console.error('❌ Error submitting survey response:', err);
      console.error('❌ Error details:', err.response?.data);
      if (err?.response?.status === 409) {
        alert('Ya has respondido esta encuesta. Solo puedes responder una vez.');
        setShowResponseModal(false);
        loadData();
        return;
      }
      throw err;
    }
  };

  const handleModalSubmit = async (data) => {
    try {
      console.log('📤 Submitting survey data:', data);
      console.log('📋 Modal mode:', modalMode);
      
      if (modalMode === 'create') {
        // Validate we have at least one question
        if (!data.questions || data.questions.length === 0) {
          alert('Debe agregar al menos una pregunta');
          return;
        }

        // Step 1: Create the survey WITH the first question (backend requirement)
        const firstQuestion = data.questions[0];
        const surveyData = {
          title: data.title,
          description: data.description,
          status: data.status,
          start_date: data.start_date || null,
          end_date: data.end_date || null,
          question: {
            title: firstQuestion.title,
            question_type_id: firstQuestion.question_type_id,
            options: firstQuestion.options
          }
        };
        
        console.log('📝 Step 1: Creating survey with first question...', surveyData);
        const surveyResult = await surveyAPI.create(surveyData);
        console.log('✅ Survey created:', surveyResult);
        
        // Extract survey_id from response - try multiple paths and formats
        let newSurveyId;
        if (surveyResult.data?.data?.survey_id) {
          newSurveyId = surveyResult.data.data.survey_id;
        } else if (surveyResult.data?.data?.surveyId) {
          newSurveyId = surveyResult.data.data.surveyId;
        } else if (surveyResult.data?.survey_id) {
          newSurveyId = surveyResult.data.survey_id;
        } else if (surveyResult.data?.surveyId) {
          newSurveyId = surveyResult.data.surveyId;
        } else if (surveyResult.survey_id) {
          newSurveyId = surveyResult.survey_id;
        } else if (surveyResult.surveyId) {
          newSurveyId = surveyResult.surveyId;
        }
        
        console.log('🆔 New survey ID:', newSurveyId);
        
        if (!newSurveyId) {
          console.error('❌ Could not extract survey_id from response:', surveyResult);
          alert('Error: No se pudo obtener el ID de la encuesta creada');
          return;
        }
        
        // Step 2: Create remaining questions (if any)
        if (data.questions.length > 1 && newSurveyId) {
          console.log(`📝 Step 2: Creating ${data.questions.length - 1} additional questions...`);
          
          for (let i = 1; i < data.questions.length; i++) {
            const question = data.questions[i];
            const questionData = {
              survey_id: newSurveyId,
              title: question.title,
              question_type_id: question.question_type_id,
              options: question.options
            };
            
            console.log(`📝 Creating question ${i + 1}/${data.questions.length}:`, questionData);
            const questionResult = await surveyAPI.createQuestion(questionData);
            console.log(`✅ Question ${i + 1} created:`, questionResult);
          }
          
          console.log('✅ All additional questions created successfully!');
        } else {
          console.log('ℹ️ No additional questions to create (only 1 question total)');
        }
        
        alert('¡Encuesta creada exitosamente!');
      } else if (modalMode === 'edit') {
        const result = await surveyAPI.update(editingSurvey.survey_id, data);
        console.log('✅ Survey updated:', result);
      }
      
      setShowModal(false);
      loadData();
    } catch (err) {
      console.error('❌ Error saving survey:', err);
      console.error('❌ Error details:', err.response?.data);
      console.error('❌ Error status:', err.response?.status);
      alert('Error al crear la encuesta: ' + (err.response?.data?.message || err.message));
      throw err;
    }
  };

  const handleModalClose = () => {
    setShowModal(false);
    setEditingSurvey(null);
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      'active': { class: 'success', text: 'Activa' },
      'inactive': { class: 'secondary', text: 'Inactiva' },
      'draft': { class: 'warning', text: 'Borrador' },
      'closed': { class: 'danger', text: 'Cerrada' }
    };
    
    const config = statusConfig[status] || { class: 'secondary', text: status };
    
    return (
      <span className={`badge bg-${config.class}`}>
        {config.text}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="surveys-page">
        <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Cargando...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="surveys-page">
        <div className="alert alert-danger" role="alert">
          <i className="bi bi-exclamation-triangle me-2"></i>
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="surveys-page">
      {/* Header */}
      <div className="page-header">
        <h1>{isAdmin ? 'Gestión de Encuestas' : 'Encuestas Disponibles'}</h1>
        <div className="header-actions">
          {isAdmin && (
            <button 
              className="btn btn-outline-primary me-2" 
              onClick={handleCreate}
            >
              <i className="bi bi-plus-lg me-1"></i>
              Crear encuesta
            </button>
          )}
        </div>
      </div>

      {/* Surveys Grid */}
      <div className="surveys-container">
        {surveys.length === 0 ? (
          <div className="empty-state">
            <i className="bi bi-clipboard-x display-1 text-muted mb-3"></i>
            <p>{isAdmin ? 'No hay encuestas creadas' : 'No hay encuestas disponibles para responder'}</p>
          </div>
        ) : (
          <div className="surveys-grid">
            {surveys.map((survey) => {
              const surveyLookupId = normalizeSurveyId(survey.survey_id);
              const alreadyAnswered =
                surveyLookupId != null && answeredSurveys.has(surveyLookupId);

              return (
                <div key={survey.survey_id} className="survey-card">
                <div className="survey-header">
                  <h3 className="survey-title">{survey.title}</h3>
                  {getStatusBadge(survey.status)}
                </div>
                
         
                
                <div className="survey-actions">
                  {isAdmin ? (
                    <>
                      <button 
                        className="btn btn-outline-primary btn-sm"
                        onClick={() => handleEdit(survey)}
                        title="Editar encuesta"
                      >
                        <i className="bi bi-pencil me-1"></i>
                        Editar
                      </button>
                      
                      <button 
                        className="btn btn-outline-danger btn-sm"
                        onClick={() => handleDelete(survey)}
                        title="Eliminar encuesta"
                      >
                        <i className="bi bi-trash me-1"></i>
                        Eliminar
                      </button>
                      
                      <button 
                        className="btn btn-outline-info btn-sm"
                        onClick={() => handleView(survey)}
                        title="Vista previa"
                      >
                        <i className="bi bi-eye me-1"></i>
                        Vista previa
                      </button>
                      
                      {survey.status === 'active' && (
                        <button 
                          className="btn btn-outline-warning btn-sm"
                          onClick={() => handleFinalize(survey)}
                          title="Finalizar encuesta"
                        >
                          <i className="bi bi-check-circle me-1"></i>
                          Finalizar
                        </button>
                      )}
                      
                      {(survey.status === 'closed' || survey.status === 'active') && (
                        <button 
                          className="btn btn-outline-success btn-sm"
                          onClick={() => handleViewResults(survey)}
                          title="Ver resultados y estadísticas"
                        >
                          <i className="bi bi-bar-chart me-1"></i>
                          Ver resultados
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      {alreadyAnswered ? (
                        <div className="alert alert-success mb-0 text-center">
                          <i className="bi bi-check-circle-fill me-2"></i>
                          Ya has respondido esta encuesta
                        </div>
                      ) : (
                        <button 
                          className="btn btn-primary w-100"
                          onClick={() => handleRespond(survey)}
                          title="Responder encuesta"
                        >
                          <i className="bi bi-pencil-square me-2"></i>
                          Responder Encuesta
                        </button>
                      )}
                    </>
                  )}
                </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Admin Modal - Create/Edit */}
      {showModal && (
        <SurveyModal
          show={showModal}
          mode={modalMode}
          survey={editingSurvey}
          onClose={handleModalClose}
          onSubmit={handleModalSubmit}
        />
      )}

      {/* User Response Modal */}
      {showResponseModal && editingSurvey && (
        <SurveyResponseModal
          show={showResponseModal}
          survey={editingSurvey}
          onClose={() => setShowResponseModal(false)}
          onSubmit={handleResponseSubmit}
        />
      )}

      {/* Admin Results Modal */}
      {showResultsModal && editingSurvey && (
        <SurveyResultsModal
          show={showResultsModal}
          survey={editingSurvey}
          onClose={() => setShowResultsModal(false)}
        />
      )}
    </div>
  );
};

export default Surveys; 