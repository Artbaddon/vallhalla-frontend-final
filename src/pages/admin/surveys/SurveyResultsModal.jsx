import React, { useState, useEffect } from 'react';
import { surveyAPI } from '../../../services/api';
import './SurveyModal.css';

const SurveyResultsModal = ({ show, survey, onClose }) => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('charts'); // 'charts' or 'table'

  useEffect(() => {
    if (show && survey) {
      loadStats();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, survey]);

  const loadStats = async () => {
    try {
      setLoading(true);
      setError(null);
      
      console.log('📊 Loading results for survey:', survey.survey_id);
      
      // Load answers from backend
      const answersResponse = await surveyAPI.getStats(survey.survey_id);
      console.log('📊 Answers response:', answersResponse);
      
      // Load questions to get question details
      const questionsResponse = await surveyAPI.getQuestions(survey.survey_id);
      console.log('📊 Questions response:', questionsResponse);
      
      // Extract answers array
      let answers = [];
      if (Array.isArray(answersResponse)) {
        answers = answersResponse;
      } else if (answersResponse.data && Array.isArray(answersResponse.data)) {
        answers = answersResponse.data;
      } else if (answersResponse.answers && Array.isArray(answersResponse.answers)) {
        answers = answersResponse.answers;
      }
      
      // Extract questions array
      let questions = [];
      if (Array.isArray(questionsResponse)) {
        questions = questionsResponse;
      } else if (questionsResponse.data && Array.isArray(questionsResponse.data)) {
        questions = questionsResponse.data;
      } else if (questionsResponse.questions && Array.isArray(questionsResponse.questions)) {
        questions = questionsResponse.questions;
      }
      
      console.log('✅ Processed answers:', answers);
      console.log('✅ Processed questions:', questions);
      
      // Process and format the data
      const processedStats = {
        totalResponses: new Set(answers.map(a => a.user_id)).size,
        totalQuestions: questions.length,
        completionRate: questions.length > 0 
          ? ((new Set(answers.map(a => a.user_id)).size / questions.length) * 100).toFixed(1)
          : 0,
        questions: questions.map(q => ({
          ...q,
          answers: answers.filter(a => a.question_id === (q.question_id || q.id))
        })),
        responses: answers
      };
      
      console.log('✅ Processed stats:', processedStats);
      setStats(processedStats);
    } catch (err) {
      console.error('❌ Error loading stats:', err);
      console.error('❌ Error details:', err.response?.data);
      setError('Error al cargar las estadísticas');
    } finally {
      setLoading(false);
    }
  };

  const getQuestionType = (question) => {
    const typeMap = {
      1: 'Pregunta Abierta',
      2: 'Selección Única',
      3: 'Opción Múltiple',
      4: 'Escala'
    };
    return question.type || typeMap[question.question_type_id] || 'Pregunta Abierta';
  };

  const renderChart = (question, results) => {
    if (!results || results.length === 0) {
      return <p className="text-muted">No hay respuestas para esta pregunta</p>;
    }

    const questionType = getQuestionType(question);

    // For open-ended questions, show text responses
    if (questionType === 'Pregunta Abierta') {
      return (
        <div className="open-responses">
          {results.map((result, idx) => (
            <div key={idx} className="response-item p-2 mb-2 bg-light rounded">
              <small className="text-muted">Respuesta {idx + 1}:</small>
              <p className="mb-0">{result.value || result.answer}</p>
            </div>
          ))}
        </div>
      );
    }

    // For scale questions, calculate average
    if (questionType === 'Escala') {
      const values = results.map(r => parseInt(r.value || r.answer));
      const average = values.reduce((sum, val) => sum + val, 0) / values.length;
      const distribution = [1, 2, 3, 4, 5].map(val => ({
        value: val,
        count: values.filter(v => v === val).length
      }));

      return (
        <div className="scale-results">
          <div className="average-score mb-3">
            <h4>Promedio: {average.toFixed(2)}</h4>
            <div className="stars">
              {[1, 2, 3, 4, 5].map(star => (
                <i
                  key={star}
                  className={`bi ${star <= Math.round(average) ? 'bi-star-fill' : 'bi-star'} text-warning`}
                ></i>
              ))}
            </div>
          </div>
          <div className="distribution">
            {distribution.map(item => {
              const percentage = (item.count / results.length) * 100;
              return (
                <div key={item.value} className="distribution-bar mb-2">
                  <div className="d-flex justify-content-between mb-1">
                    <span>{item.value} estrellas</span>
                    <span>{item.count} ({percentage.toFixed(1)}%)</span>
                  </div>
                  <div className="progress">
                    <div
                      className="progress-bar bg-warning"
                      style={{ width: `${percentage}%` }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // For multiple choice and single selection, show bar chart
    const answerCounts = {};
    results.forEach(result => {
      const answerValue = result.value || result.answer || '';
      const answers = answerValue.split(', ');
      answers.forEach(answer => {
        if (answer.trim()) {
          answerCounts[answer] = (answerCounts[answer] || 0) + 1;
        }
      });
    });

    const sortedAnswers = Object.entries(answerCounts).sort((a, b) => b[1] - a[1]);
    const maxCount = Math.max(...Object.values(answerCounts));

    return (
      <div className="bar-chart">
        {sortedAnswers.map(([answer, count]) => {
          const percentage = (count / results.length) * 100;
          const barWidth = (count / maxCount) * 100;
          
          return (
            <div key={answer} className="chart-bar mb-3">
              <div className="d-flex justify-content-between mb-1">
                <span className="answer-label">{answer}</span>
                <span className="answer-count">
                  {count} respuesta{count !== 1 ? 's' : ''} ({percentage.toFixed(1)}%)
                </span>
              </div>
              <div className="progress" style={{ height: '30px' }}>
                <div
                  className="progress-bar bg-primary"
                  style={{ width: `${barWidth}%` }}
                  role="progressbar"
                >
                  {count}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderTable = () => {
    if (!stats || !stats.responses || stats.responses.length === 0) {
      return (
        <div className="alert alert-info">
          No hay respuestas registradas para esta encuesta.
        </div>
      );
    }

    return (
      <div className="table-responsive">
        <table className="table table-striped table-bordered">
          <thead>
            <tr>
              <th>#</th>
              <th>Usuario</th>
              <th>Fecha</th>
              {stats.questions && stats.questions.map((question, idx) => {
                const questionText = question.title || question.text || 'Sin título';
                return (
                  <th key={question.question_id || idx}>
                    {questionText.substring(0, 50)}
                    {questionText.length > 50 ? '...' : ''}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {stats.responses.map((response, idx) => (
              <tr key={response.response_id || idx}>
                <td>{idx + 1}</td>
                <td>{response.user_name || 'Anónimo'}</td>
                <td>
                  {response.created_at
                    ? new Date(response.created_at).toLocaleDateString('es-ES')
                    : 'N/A'}
                </td>
                {response.answers && response.answers.map((answer, aidx) => (
                  <td key={aidx}>
                    {answer.answer?.length > 100
                      ? `${answer.answer.substring(0, 100)}...`
                      : answer.answer}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  if (!show) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-dialog modal-dialog-scrollable modal-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">
              <i className="bi bi-bar-chart me-2"></i>
              Resultados: {survey.title}
            </h5>
            <button type="button" className="btn-close" onClick={onClose}></button>
          </div>

          <div className="modal-body">
            {loading ? (
              <div className="text-center py-5">
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Cargando estadísticas...</span>
                </div>
              </div>
            ) : error ? (
              <div className="alert alert-danger">
                <i className="bi bi-exclamation-triangle me-2"></i>
                {error}
              </div>
            ) : (
              <>
                {/* Summary Stats */}
                <div className="stats-summary mb-4">
                  <div className="row">
                    <div className="col-md-4">
                      <div className="stat-card text-center p-3 border rounded">
                        <i className="bi bi-people display-4 text-primary"></i>
                        <h3 className="mt-2">{stats?.totalResponses || 0}</h3>
                        <p className="text-muted mb-0">Total de respuestas</p>
                      </div>
                    </div>
                    <div className="col-md-4">
                      <div className="stat-card text-center p-3 border rounded">
                        <i className="bi bi-question-circle display-4 text-info"></i>
                        <h3 className="mt-2">{stats?.questions?.length || 0}</h3>
                        <p className="text-muted mb-0">Preguntas</p>
                      </div>
                    </div>
                    <div className="col-md-4">
                      <div className="stat-card text-center p-3 border rounded">
                        <i className="bi bi-check-circle display-4 text-success"></i>
                        <h3 className="mt-2">{stats?.completionRate || 0}%</h3>
                        <p className="text-muted mb-0">Tasa de finalización</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* View Mode Toggle */}
                <div className="btn-group mb-4" role="group">
                  <button
                    type="button"
                    className={`btn ${viewMode === 'charts' ? 'btn-primary' : 'btn-outline-primary'}`}
                    onClick={() => setViewMode('charts')}
                  >
                    <i className="bi bi-bar-chart me-1"></i>
                    Gráficas
                  </button>
                  <button
                    type="button"
                    className={`btn ${viewMode === 'table' ? 'btn-primary' : 'btn-outline-primary'}`}
                    onClick={() => setViewMode('table')}
                  >
                    <i className="bi bi-table me-1"></i>
                    Tabla
                  </button>
                </div>

                {/* Content based on view mode */}
                {viewMode === 'charts' ? (
                  <div className="questions-results">
                    {stats?.questions && stats.questions.length > 0 ? (
                      stats.questions.map((question, index) => {
                        const questionResults = stats.questionResults?.[question.question_id] || [];
                        const questionText = question.title || question.text || 'Sin título';
                        const questionType = getQuestionType(question);
                        return (
                          <div key={question.question_id || index} className="question-result mb-4 p-3 border rounded">
                            <h5 className="mb-3">
                              <span className="badge bg-primary me-2">{index + 1}</span>
                              {questionText}
                              <span className="badge bg-secondary ms-2">{questionType}</span>
                            </h5>
                            <div className="result-chart">
                              {renderChart(question, questionResults)}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="alert alert-info">
                        No hay preguntas configuradas en esta encuesta.
                      </div>
                    )}
                  </div>
                ) : (
                  renderTable()
                )}
              </>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SurveyResultsModal;
