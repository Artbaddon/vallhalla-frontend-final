import React, { useState, useEffect } from 'react';
import { surveyAPI } from '../../../services/api';
import './SurveyModal.css';

const SurveyResponseModal = ({ show, survey, onClose, onSubmit }) => {
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (show && survey) {
      loadQuestions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, survey]);

  const loadQuestions = async () => {
    try {
      setLoading(true);
      setError(null);
      
      console.log('🔍 Survey object received:', survey);
      console.log('🔍 Survey ID:', survey.survey_id);
      
      // Always fetch questions from API since they're not embedded in survey
      console.log('📡 Fetching questions from API for survey_id:', survey.survey_id);
      const response = await surveyAPI.getQuestions(survey.survey_id);
      console.log('📡 Full API Response:', response);
      
      // Handle different response structures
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
      
      console.log('✅ Questions loaded:', questionsData);
      console.log('✅ Number of questions:', questionsData.length);
      if (questionsData.length > 0) {
        console.log('✅ First question structure:', questionsData[0]);
      }
      
      setQuestions(questionsData);
      initializeAnswers(questionsData);
    } catch (err) {
      console.error('❌ Error loading questions:', err);
      console.error('❌ Error response:', err.response);
      console.error('❌ Error details:', err.response?.data);
      console.error('❌ Error status:', err.response?.status);
      setError('Error al cargar las preguntas de la encuesta');
    } finally {
      setLoading(false);
    }
  };

  const initializeAnswers = (questionsData) => {
    const initialAnswers = {};
    questionsData.forEach(question => {
      const questionId = question.question_id || question.id;
      // Map question_type_id to question type
      // Based on your backend: 1=text, 2=multiple_choice, 3=checkbox, 4=scale
      const questionType = getQuestionType(question);
      
      if (questionType === 'Opción Múltiple') {
        initialAnswers[questionId] = [];
      } else {
        initialAnswers[questionId] = '';
      }
    });
    setAnswers(initialAnswers);
  };

  const getQuestionType = (question) => {
    // Map question_type_id to human-readable type
    const typeMap = {
      1: 'Pregunta Abierta',      // text
      2: 'Selección Única',        // multiple_choice (single select)
      3: 'Opción Múltiple',        // checkbox (multi select)
      4: 'Escala'                  // scale
    };
    
    return question.type || typeMap[question.question_type_id] || 'Pregunta Abierta';
  };

  const handleAnswerChange = (questionId, value, type) => {
    if (type === 'Opción Múltiple') {
      setAnswers(prev => {
        const currentAnswers = prev[questionId] || [];
        const newAnswers = currentAnswers.includes(value)
          ? currentAnswers.filter(v => v !== value)
          : [...currentAnswers, value];
        return { ...prev, [questionId]: newAnswers };
      });
    } else {
      setAnswers(prev => ({ ...prev, [questionId]: value }));
    }
  };

  const validateAnswers = () => {
    for (const question of questions) {
      const questionId = question.question_id || question.id;
      const questionText = question.title || question.text || 'esta pregunta';
      const answer = answers[questionId];
      
      if (!answer || (Array.isArray(answer) && answer.length === 0) || answer === '') {
        alert(`Por favor responda: ${questionText}`);
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateAnswers()) {
      return;
    }

    try {
      setSubmitting(true);
      
      console.log('📤 Submitting answers:', answers);
      console.log('📝 Survey ID:', survey.survey_id);
      
      // Format answers for backend - each answer is a separate object
      // Backend expects: {survey_id, question_id, user_id, value}
      const formattedAnswers = Object.entries(answers).map(([questionId, answer]) => ({
        survey_id: survey.survey_id,
        question_id: parseInt(questionId),
        // user_id will be added by backend from auth token
        value: Array.isArray(answer) ? answer.join(', ') : String(answer)
      }));

      console.log('✅ Formatted answers:', formattedAnswers);
      await onSubmit(formattedAnswers);
    } catch (err) {
      console.error('❌ Error submitting answers:', err);
      alert('Error al enviar las respuestas. Por favor intente de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderQuestionInput = (question) => {
    const questionId = question.question_id || question.id;
    const questionType = getQuestionType(question);
    const questionText = question.title || question.text || 'Sin título';
    const questionOptions = question.options || [];

    console.log('🎨 Rendering question:', { questionId, questionType, questionText, options: questionOptions });

    switch (questionType) {
      case 'Pregunta Abierta':
        return (
          <textarea
            className="form-control"
            rows="3"
            value={answers[questionId] || ''}
            onChange={(e) => handleAnswerChange(questionId, e.target.value, questionType)}
            placeholder="Escriba su respuesta aquí..."
            required
          />
        );

      case 'Selección Única':
        return (
          <div className="options-list">
            {questionOptions.map((option, idx) => (
              <div key={idx} className="form-check">
                <input
                  className="form-check-input"
                  type="radio"
                  name={`question-${questionId}`}
                  id={`question-${questionId}-option-${idx}`}
                  value={option}
                  checked={answers[questionId] === option}
                  onChange={(e) => handleAnswerChange(questionId, e.target.value, questionType)}
                  required
                />
                <label
                  className="form-check-label"
                  htmlFor={`question-${questionId}-option-${idx}`}
                >
                  {option}
                </label>
              </div>
            ))}
          </div>
        );

      case 'Opción Múltiple':
        return (
          <div className="options-list">
            {questionOptions.map((option, idx) => (
              <div key={idx} className="form-check">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id={`question-${questionId}-option-${idx}`}
                  value={option}
                  checked={(answers[questionId] || []).includes(option)}
                  onChange={(e) => handleAnswerChange(questionId, e.target.value, questionType)}
                />
                <label
                  className="form-check-label"
                  htmlFor={`question-${questionId}-option-${idx}`}
                >
                  {option}
                </label>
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
              value={answers[questionId] || 3}
              onChange={(e) => handleAnswerChange(questionId, e.target.value, questionType)}
              required
            />
            <div className="d-flex justify-content-between text-muted small">
              <span>1 - Muy malo</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
              <span>5 - Excelente</span>
            </div>
            <div className="text-center mt-2">
              <strong>Valor seleccionado: {answers[questionId] || 3}</strong>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  if (!show) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-dialog modal-dialog-scrollable modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">
              <i className="bi bi-pencil-square me-2"></i>
              Responder Encuesta
            </h5>
            <button type="button" className="btn-close" onClick={onClose} disabled={submitting}></button>
          </div>

          <div className="modal-body">
            <div className="survey-info mb-4">
              <h4>{survey.title}</h4>
              {survey.description && (
                <p className="text-muted">{survey.description}</p>
              )}
            </div>

            {loading ? (
              <div className="text-center py-4">
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Cargando preguntas...</span>
                </div>
              </div>
            ) : error ? (
              <div className="alert alert-danger">
                <i className="bi bi-exclamation-triangle me-2"></i>
                {error}
              </div>
            ) : questions.length === 0 ? (
              <div className="alert alert-warning">
                <i className="bi bi-info-circle me-2"></i>
                Esta encuesta no tiene preguntas configuradas.
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="questions-container">
                  {questions.map((question, index) => {
                    const questionId = question.question_id || question.id;
                    const questionText = question.title || question.text || 'Sin título';
                    const questionType = getQuestionType(question);
                    
                    return (
                      <div key={questionId} className="question-item mb-4 p-3 border rounded">
                        <div className="question-header mb-3">
                          <span className="badge bg-primary me-2">{index + 1}</span>
                          <strong>{questionText}</strong>
                          <span className="badge bg-secondary ms-2">{questionType}</span>
                        </div>
                        <div className="question-answer">
                          {renderQuestionInput(question)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={onClose}
                    disabled={submitting}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                        Enviando...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check-lg me-1"></i>
                        Enviar respuestas
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SurveyResponseModal;
