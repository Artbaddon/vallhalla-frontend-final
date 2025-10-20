import React, { useState, useEffect, useCallback } from 'react';
import { surveyAPI } from '../../../services/api';
import './SurveyModal.css';

const SurveyModal = ({ show, mode, survey, onClose, onSubmit }) => {
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    start_date: '',
    end_date: '',
    status: 'draft',
    questions: []
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Survey statuses (backend expects English values)
  const surveyStatuses = [
    { value: 'draft', label: 'Borrador' },
    { value: 'active', label: 'Activa' },
    { value: 'inactive', label: 'Inactiva' },
    { value: 'closed', label: 'Finalizada' }
  ];

  // Question types
  const questionTypes = [
    { value: 'Pregunta Abierta', label: 'Pregunta Abierta' },
    { value: 'Opción Múltiple', label: 'Opción Múltiple' },
    { value: 'Selección Única', label: 'Selección Única' },
    { value: 'Escala', label: 'Escala de Calificación' }
  ];

  useEffect(() => {
    if (show && survey && (mode === 'edit' || mode === 'view')) {
      setFormData({
        title: survey.title || '',
        description: survey.description || '',
        start_date: survey.start_date ? survey.start_date.split('T')[0] : '',
        end_date: survey.end_date ? survey.end_date.split('T')[0] : '',
        status: survey.status || 'draft',
        questions: survey.questions || []
      });
      
      // Load questions for view mode
      if (mode === 'view' && survey.survey_id) {
        loadQuestionsForView(survey.survey_id);
      }
    } else if (show && mode === 'create') {
      setFormData({
        title: '',
        description: '',
        start_date: '',
        end_date: '',
        status: 'draft',
        questions: [{
          id: Date.now(),
          type: 'Pregunta Abierta',
          text: '',
          options: []
        }]
      });
    }
    setErrors({});
  }, [show, survey, mode]);

  const loadQuestionsForView = async (surveyId) => {
    try {
      setLoadingQuestions(true);
      console.log('📡 Loading questions for survey:', surveyId);
      const response = await surveyAPI.getQuestions(surveyId);
      console.log('📡 Full API Response:', response);
      
      let questionsData = [];
      if (Array.isArray(response)) {
        questionsData = response;
      } else if (response.data && Array.isArray(response.data)) {
        questionsData = response.data;
      } else if (response.questions && Array.isArray(response.questions)) {
        questionsData = response.questions;
      }
      
      // Parse options from JSON string to array
      questionsData = questionsData.map(q => {
        let parsedOptions = q.options;
        
        // If options is a string, try to parse it as JSON
        if (typeof q.options === 'string' && q.options) {
          try {
            parsedOptions = JSON.parse(q.options);
          } catch (e) {
            console.warn('Failed to parse options for question:', q.question_id, e);
            parsedOptions = [];
          }
        }
        
        return {
          ...q,
          options: parsedOptions
        };
      });
      
      console.log('✅ Questions parsed:', questionsData);
      console.log('✅ Number of questions:', questionsData.length);
      
      if (questionsData.length > 0) {
        console.log('✅ First question:', questionsData[0]);
      }
      
      setFormData(prev => ({
        ...prev,
        questions: questionsData
      }));
    } catch (err) {
      console.error('❌ Error loading questions:', err);
      console.error('❌ Error details:', err.response?.data);
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    
    // Clear error for this field
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  const handleQuestionChange = (questionId, field, value) => {
    setFormData(prev => ({
      ...prev,
      questions: prev.questions.map(q => 
        q.id === questionId ? { ...q, [field]: value } : q
      )
    }));
  };

  const addOption = (questionId) => {
    setFormData(prev => ({
      ...prev,
      questions: prev.questions.map(q => 
        q.id === questionId 
          ? { ...q, options: [...(q.options || []), ''] }
          : q
      )
    }));
  };

  const removeOption = (questionId, optionIndex) => {
    setFormData(prev => ({
      ...prev,
      questions: prev.questions.map(q => 
        q.id === questionId 
          ? { ...q, options: q.options.filter((_, idx) => idx !== optionIndex) }
          : q
      )
    }));
  };

  const handleOptionChange = (questionId, optionIndex, value) => {
    setFormData(prev => ({
      ...prev,
      questions: prev.questions.map(q => 
        q.id === questionId 
          ? { 
              ...q, 
              options: q.options.map((opt, idx) => idx === optionIndex ? value : opt) 
            }
          : q
      )
    }));
  };

  const addQuestion = () => {
    const newQuestion = {
      id: Date.now(),
      type: 'Pregunta Abierta',
      text: '',
      options: []
    };
    setFormData(prev => ({
      ...prev,
      questions: [...prev.questions, newQuestion]
    }));
  };

  const removeQuestion = (questionId) => {
    setFormData(prev => ({
      ...prev,
      questions: prev.questions.filter(q => q.id !== questionId)
    }));
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.title.trim()) {
      newErrors.title = 'El título de la encuesta es requerido';
    }

    if (mode === 'create') {
      if (formData.questions.length === 0) {
        newErrors.questions = 'Debe agregar al menos una pregunta';
      }

      if (formData.questions.length > 0 && !formData.questions[0].text.trim()) {
        newErrors[`question_${formData.questions[0].id}`] = 'La pregunta es requerida';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      if (mode === 'create') {
        // Validate that we have at least one question with text
        const validQuestions = formData.questions.filter(q => q.text.trim());
        
        if (validQuestions.length === 0) {
          setErrors({ submit: 'Debe agregar al menos una pregunta con texto' });
          setLoading(false);
          return;
        }

        // Send all questions to backend
        const submitData = {
          title: formData.title.trim(),
          description: formData.description?.trim() || '',
          status: formData.status,
          start_date: formData.start_date || null,
          end_date: formData.end_date || null,
          questions: validQuestions.map(q => ({
            title: q.text.trim(),
            question_type_id: getQuestionTypeId(q.type),
            options: (q.type === 'Opción Múltiple' || q.type === 'Selección Única') 
              ? q.options.filter(opt => opt.trim()) 
              : null
          }))
        };
        
        console.log('📤 Sending survey data:', submitData);
        await onSubmit(submitData);
      } else if (mode === 'edit') {
        // Backend only accepts title and status for updates
        const submitData = {
          title: formData.title.trim(),
          status: formData.status
        };
        await onSubmit(submitData);
      }
    } catch (error) {
      console.error('Error submitting survey:', error);
      setErrors({ submit: 'Error al guardar la encuesta' });
    } finally {
      setLoading(false);
    }
  };

  // Helper function to map question_type_id to readable type
  const getQuestionType = (question) => {
    const typeMap = {
      1: 'Pregunta Abierta',
      2: 'Selección Única',
      3: 'Opción Múltiple',
      4: 'Escala'
    };
    return question.type || typeMap[question.question_type_id] || 'Pregunta Abierta';
  };

  // Helper function to render preview of question input
  const renderQuestionPreview = (question) => {
    const questionType = getQuestionType(question);
    const questionOptions = question.options || [];

    switch (questionType) {
      case 'Pregunta Abierta':
        return (
          <textarea
            className="form-control"
            rows="3"
            placeholder="Respuesta abierta..."
            disabled
          />
        );

      case 'Selección Única':
        return (
          <div className="question-options">
            {questionOptions.map((option, idx) => (
              <div key={idx} className="form-check">
                <input className="form-check-input" type="radio" disabled />
                <label className="form-check-label">{option}</label>
              </div>
            ))}
          </div>
        );

      case 'Opción Múltiple':
        return (
          <div className="question-options">
            {questionOptions.map((option, idx) => (
              <div key={idx} className="form-check">
                <input className="form-check-input" type="checkbox" disabled />
                <label className="form-check-label">{option}</label>
              </div>
            ))}
          </div>
        );

      case 'Escala':
        return (
          <div className="scale-input">
            <input
              type="range"
              className="form-range"
              min="1"
              max="5"
              defaultValue="3"
              disabled
            />
            <div className="d-flex justify-content-between text-muted small">
              <span>1 - Muy malo</span>
              <span>3</span>
              <span>5 - Excelente</span>
            </div>
          </div>
        );

      default:
        return null;
    }
  };
  const getQuestionTypeId = (questionType) => {
    const typeMap = {
      'Pregunta Abierta': 1, // text
      'Opción Múltiple': 3,  // checkbox (multiple answers)
      'Selección Única': 2,  // multiple_choice (single answer)
      'Escala': 4            // rating
    };
    return typeMap[questionType] || 1;
  };

  const handleClose = useCallback(() => {
    if (!loading) {
      onClose();
    }
  }, [loading, onClose]);

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      handleClose();
    }
  };

  const handleEscapeKey = useCallback((e) => {
    if (e.key === 'Escape') {
      handleClose();
    }
  }, [handleClose]);

  useEffect(() => {
    if (show) {
      document.addEventListener('keydown', handleEscapeKey);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }

    return () => {
      document.removeEventListener('keydown', handleEscapeKey);
      document.body.style.overflow = 'unset';
    };
  }, [handleEscapeKey, show]);

  if (!show) return null;

  const getTitle = () => {
    switch (mode) {
      case 'create': return 'Crear Nueva Encuesta';
      case 'edit': return 'Editar Encuesta';
      case 'view': return 'Detalles de la Encuesta';
      default: return 'Encuesta';
    }
  };

  return (
    <div className="modal-overlay" onClick={handleBackdropClick}>
      <div className="modal-container">
        <div className="modal-header">
          <h2>{getTitle()}</h2>
          <button 
            type="button" 
            className="btn-close" 
            onClick={handleClose}
            disabled={loading}
          >
            <i className="bi bi-x"></i>
          </button>
        </div>

        {mode === 'view' ? (
          <div className="modal-body">
            <div className="survey-preview">
              <div className="survey-header-info">
                <h3>{survey?.title}</h3>
                {survey?.description && (
                  <p className="survey-description">{survey.description}</p>
                )}
              </div>
              
              {loadingQuestions ? (
                <div className="text-center py-4">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Cargando preguntas...</span>
                  </div>
                </div>
              ) : formData.questions.length === 0 ? (
                <div className="alert alert-warning">
                  <i className="bi bi-info-circle me-2"></i>
                  Esta encuesta no tiene preguntas configuradas.
                </div>
              ) : (
                <div className="survey-questions">
                  {formData.questions.map((question, index) => {
                    const questionId = question.question_id || question.id;
                    const questionText = question.title || question.text || 'Sin título';
                    const questionType = getQuestionType(question);
                    
                    return (
                      <div key={questionId} className="question-preview">
                        <div className="question-header">
                          <span className="question-number">Pregunta #{index + 1}</span>
                          <span className="badge bg-secondary">{questionType}</span>
                        </div>
                        <div className="question-content">
                          <p className="question-text">{questionText}</p>
                          <div className="question-input">
                            {renderQuestionPreview(question)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="modal-body">
              <div className="form-section">
                <div className="form-group">
                  <label htmlFor="title" className="form-label">
                    Título de la encuesta
                  </label>
                  <input
                    type="text"
                    id="title"
                    name="title"
                    className={`form-control ${errors.title ? 'is-invalid' : ''}`}
                    value={formData.title}
                    onChange={handleChange}
                    placeholder="Ingrese el título de la encuesta"
                    disabled={loading}
                  />
                  {errors.title && (
                    <div className="invalid-feedback">{errors.title}</div>
                  )}
                </div>

                {mode === 'create' && (
                  <div className="form-group">
                    <label htmlFor="description" className="form-label">
                      Descripción
                    </label>
                    <textarea
                      id="description"
                      name="description"
                      className={`form-control ${errors.description ? 'is-invalid' : ''}`}
                      value={formData.description}
                      onChange={handleChange}
                      placeholder="Ingrese la descripción de la encuesta"
                      rows={4}
                      disabled={loading}
                    />
                    {errors.description && (
                      <div className="invalid-feedback">{errors.description}</div>
                    )}
                  </div>
                )}

                {mode === 'create' && (
                  <div className="questions-section">
                  <h4>Preguntas</h4>
                  {formData.questions.map((question, index) => (
                    <div key={question.id} className="question-item">
                      <div className="question-header">
                        <h5>Pregunta #{index + 1}</h5>
                        {formData.questions.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => removeQuestion(question.id)}
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        )}
                      </div>
                      
                      <div className="form-group">
                        <label className="form-label">Tipo de pregunta</label>
                        <select
                          className="form-select"
                          value={question.type}
                          onChange={(e) => {
                            const newType = e.target.value;
                            handleQuestionChange(question.id, 'type', newType);
                            // Initialize options array if switching to multiple choice types
                            if ((newType === 'Opción Múltiple' || newType === 'Selección Única') && 
                                (!question.options || question.options.length === 0)) {
                              handleQuestionChange(question.id, 'options', ['', '']);
                            }
                          }}
                        >
                          {questionTypes.map(type => (
                            <option key={type.value} value={type.value}>
                              {type.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Pregunta</label>
                        <textarea
                          className={`form-control ${errors[`question_${question.id}`] ? 'is-invalid' : ''}`}
                          value={question.text}
                          onChange={(e) => handleQuestionChange(question.id, 'text', e.target.value)}
                          placeholder="Escriba su pregunta aquí"
                          rows={3}
                        />
                        {errors[`question_${question.id}`] && (
                          <div className="invalid-feedback">{errors[`question_${question.id}`]}</div>
                        )}
                      </div>

                      {/* Options for Multiple Choice and Single Selection */}
                      {(question.type === 'Opción Múltiple' || question.type === 'Selección Única') && (
                        <div className="form-group">
                          <label className="form-label">Opciones</label>
                          {(question.options || []).map((option, optIdx) => (
                            <div key={optIdx} className="input-group mb-2">
                              <input
                                type="text"
                                className="form-control"
                                value={option}
                                onChange={(e) => handleOptionChange(question.id, optIdx, e.target.value)}
                                placeholder={`Opción ${optIdx + 1}`}
                              />
                              {question.options.length > 2 && (
                                <button
                                  type="button"
                                  className="btn btn-outline-danger"
                                  onClick={() => removeOption(question.id, optIdx)}
                                >
                                  <i className="bi bi-x"></i>
                                </button>
                              )}
                            </div>
                          ))}
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => addOption(question.id)}
                          >
                            <i className="bi bi-plus me-1"></i>
                            Agregar opción
                          </button>
                        </div>
                      )}
                    </div>
                  ))}

                  <button
                    type="button"
                    className="btn btn-outline-primary"
                    onClick={addQuestion}
                  >
                    <i className="bi bi-plus-circle me-2"></i>
                    Agregar pregunta
                  </button>

                  {errors.questions && (
                    <div className="alert alert-danger mt-3">
                      {errors.questions}
                    </div>
                  )}
                  </div>
                )}

                <div className="form-group">
                  <label htmlFor="status" className="form-label">
                    Estado
                  </label>
                  <select
                    id="status"
                    name="status"
                    className="form-select"
                    value={formData.status}
                    onChange={handleChange}
                    disabled={loading}
                  >
                    {surveyStatuses.map(status => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {errors.submit && (
                <div className="alert alert-danger mt-3">
                  <i className="bi bi-exclamation-triangle me-2"></i>
                  {errors.submit}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleClose}
                disabled={loading}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                    Guardando...
                  </>
                ) : (
                  mode === 'create' ? 'Crear encuesta' : 'Actualizar encuesta'
                )}
              </button>
            </div>
          </form>
        )}

        {mode === 'view' && (
          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleClose}
            >
              Cerrar
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default SurveyModal; 