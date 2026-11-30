import { useEffect, useMemo, useState } from 'react'
import ExamSimulator from './ExamSimulator.jsx'
import { clearExam, hasUnfinishedExam } from './examStorage.js'
import questionsData from './questions.json'
import './App.css'

const STORAGE_KEY = 'opodacil-quiz-v1'
const LETTERS = ['A', 'B', 'C', 'D']

function shuffle(ids) {
  const array = [...ids]
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[array[i], array[j]] = [array[j], array[i]]
  }
  return array
}

function normalizeOrder(mode, savedOrder, allIds) {
  if (mode !== 'random') return allIds
  const validSaved = Array.isArray(savedOrder)
    ? savedOrder.filter((id, index) => allIds.includes(id) && savedOrder.indexOf(id) === index)
    : []
  if (validSaved.length === allIds.length) return validSaved
  const missing = allIds.filter((id) => !validSaved.includes(id))
  return shuffle([...validSaved, ...missing])
}

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return {
      current: Number.isInteger(parsed.current) ? parsed.current : 0,
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      mode: parsed.mode === 'random' ? 'random' : 'sequential',
      order: Array.isArray(parsed.order) ? parsed.order : null,
    }
  } catch {
    return null
  }
}

function App() {
  const questions = questionsData
  const allIds = useMemo(() => questions.map((q) => q.id), [questions])
  const questionById = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions])
  const saved = useMemo(() => loadSavedState(), [])

  const [mode, setMode] = useState(() => (saved?.mode === 'random' ? 'random' : 'sequential'))
  const [order, setOrder] = useState(() => {
    const initialMode = saved?.mode === 'random' ? 'random' : 'sequential'
    return normalizeOrder(initialMode, saved?.order, allIds)
  })
  const [current, setCurrent] = useState(() => {
    const index = saved?.current ?? 0
    return Math.min(Math.max(index, 0), Math.max(questions.length - 1, 0))
  })
  const [answers, setAnswers] = useState(() => saved?.answers ?? {})
  const [showExam, setShowExam] = useState(false)
  const [hasSavedExam, setHasSavedExam] = useState(() => hasUnfinishedExam())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ current, answers, mode, order }))
  }, [current, answers, mode, order])

  const orderedQuestions = useMemo(
    () => order.map((id) => questionById.get(id)).filter(Boolean),
    [order, questionById],
  )

  const total = orderedQuestions.length
  const safeCurrent = Math.min(current, Math.max(total - 1, 0))
  const question = orderedQuestions[safeCurrent]
  const selected = question ? answers[question.id] : undefined
  const isAnswered = typeof selected === 'string'
  const isCorrect = isAnswered && selected === question.answer

  const answeredCount = useMemo(
    () => questions.reduce((count, q) => count + (answers[q.id] ? 1 : 0), 0),
    [questions, answers],
  )

  const correctCount = useMemo(
    () => questions.reduce((count, q) => count + (answers[q.id] === q.answer ? 1 : 0), 0),
    [questions, answers],
  )

  const wrongQuestions = useMemo(
    () => questions.filter((q) => answers[q.id] && answers[q.id] !== q.answer),
    [questions, answers],
  )

  const progress = total > 0 ? Math.round((answeredCount / total) * 100) : 0

  function handleSelect(letter) {
    if (!question || answers[question.id]) return
    setAnswers((prev) => ({ ...prev, [question.id]: letter }))
  }

  function goNext() {
    setCurrent((index) => Math.min(index + 1, total - 1))
  }

  function goPrev() {
    setCurrent((index) => Math.max(index - 1, 0))
  }

  function goToQuestion(index) {
    setCurrent(Math.min(Math.max(index, 0), Math.max(total - 1, 0)))
  }

  function handleModeChange(nextMode) {
    if (nextMode === mode) return
    const currentId = orderedQuestions[safeCurrent]?.id
    const nextOrder = nextMode === 'random' ? shuffle(allIds) : allIds
    const nextIndex = currentId ? nextOrder.indexOf(currentId) : 0
    setMode(nextMode)
    setOrder(nextOrder)
    setCurrent(nextIndex >= 0 ? nextIndex : 0)
  }

  function handleShuffle() {
    const currentId = orderedQuestions[safeCurrent]?.id
    const nextOrder = shuffle(allIds)
    const nextIndex = currentId ? nextOrder.indexOf(currentId) : 0
    setOrder(nextOrder)
    setCurrent(nextIndex >= 0 ? nextIndex : 0)
  }

  function handleReset() {
    if (!window.confirm('¿Quieres reiniciar el test? Se borrarán tus respuestas.')) return
    setAnswers({})
    setCurrent(0)
    setMode('sequential')
    setOrder(allIds)
    localStorage.removeItem(STORAGE_KEY)
  }

  function openExam(resume) {
    if (!resume) clearExam()
    setHasSavedExam(false)
    setShowExam(true)
  }

  function closeExam() {
    clearExam()
    setHasSavedExam(false)
    setShowExam(false)
  }

  if (showExam) {
    return <ExamSimulator questions={questions} onExit={closeExam} />
  }

  return (
    <div className="app">
      <header className="header">
        <p className="eyebrow">Servicio Canario de la Salud</p>
        <h1>Auxiliar de Enfermería</h1>
        <p className="subtitle">
          Repertorio definitivo · {total} preguntas. Selecciona una respuesta para ver si es correcta.
        </p>

        <div className="mode-controls" aria-label="Modo de orden de preguntas">
          <span className="mode-label">Orden:</span>
          <div className="mode-toggle" role="radiogroup" aria-label="Orden de preguntas">
            <button
              type="button"
              className={`mode-btn ${mode === 'sequential' ? 'active' : ''}`}
              role="radio"
              aria-checked={mode === 'sequential'}
              onClick={() => handleModeChange('sequential')}
            >
              En orden
            </button>
            <button
              type="button"
              className={`mode-btn ${mode === 'random' ? 'active' : ''}`}
              role="radio"
              aria-checked={mode === 'random'}
              onClick={() => handleModeChange('random')}
            >
              Aleatorio
            </button>
          </div>
          {mode === 'random' && (
            <button type="button" className="shuffle-btn" onClick={handleShuffle}>
              Mezclar de nuevo
            </button>
          )}
          <button type="button" className="exam-btn" onClick={() => openExam(false)}>
            Simulacro · 50 preguntas / 90 min
          </button>
          {hasSavedExam && (
            <button type="button" className="shuffle-btn" onClick={() => openExam(true)}>
              Continuar simulacro
            </button>
          )}
        </div>

        <div className="stats" aria-label="Estadísticas del test">
          <div className="stat">
            <span className="stat-label">Respondidas</span>
            <span className="stat-value">{answeredCount}/{total}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Aciertos</span>
            <span className="stat-value">{correctCount}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Fallos</span>
            <span className="stat-value">{wrongQuestions.length}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Progreso</span>
            <span className="stat-value">{progress}%</span>
          </div>
        </div>

        {wrongQuestions.length > 0 && (
          <div className="missed-questions" aria-label="Preguntas falladas">
            <span className="missed-label">Fallos:</span>
            <div className="missed-list">
              {wrongQuestions.map((item) => {
                const index = order.indexOf(item.id)
                return (
                  <button
                    type="button"
                    className="missed-chip"
                    key={item.id}
                    onClick={() => goToQuestion(index)}
                  >
                    {`Pregunta ${index + 1}`}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div
          className="progress"
          role="progressbar"
          aria-label="Progreso de preguntas respondidas"
          aria-valuenow={answeredCount}
          aria-valuemin={0}
          aria-valuemax={total}
        >
          <div className="progress-bar" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <main className="card">
        <div className="question-meta">
          <span className="badge">Pregunta {safeCurrent + 1} de {total}</span>
          {isAnswered && (
            <span className={`badge ${isCorrect ? '' : 'badge-muted'}`}>
              {isCorrect ? 'Acertada' : 'Fallada'}
            </span>
          )}
          {mode === 'sequential' && (
            <div className="jump-control">
              <label htmlFor="question-jump">Ir a pregunta</label>
              <select
                id="question-jump"
                name="question"
                className="question-select"
                value={safeCurrent}
                onChange={(event) => goToQuestion(Number(event.target.value))}
              >
                {orderedQuestions.map((item, index) => {
                  const status = answers[item.id]
                    ? answers[item.id] === item.answer
                      ? ' · Acertada'
                      : ' · Fallada'
                    : ''
                  return (
                    <option key={item.id} value={index}>
                      {`Pregunta ${index + 1}${status}`}
                    </option>
                  )
                })}
              </select>
            </div>
          )}
        </div>

        <h2 className="question">{question.question}</h2>

        <div className="options" role="radiogroup" aria-label={`Opciones para la pregunta ${question.id}`}>
          {LETTERS.map((letter) => {
            const optionText = question.options[letter] || ''
            const optionSelected = selected === letter
            const optionCorrect = question.answer === letter
            const showCorrect = isAnswered && optionCorrect
            const showWrong = isAnswered && optionSelected && !optionCorrect
            const dimmed = isAnswered && !optionCorrect && !optionSelected

            const className = [
              'option',
              optionSelected ? 'selected' : '',
              showCorrect ? 'correct' : '',
              showWrong ? 'wrong' : '',
              dimmed ? 'dimmed' : '',
            ]
              .filter(Boolean)
              .join(' ')

            return (
              <button
                key={letter}
                type="button"
                className={className}
                role="radio"
                aria-checked={optionSelected}
                disabled={isAnswered}
                onClick={() => handleSelect(letter)}
              >
                <span className="option-letter" aria-hidden="true">{letter}</span>
                <span className="option-text">{optionText}</span>
              </button>
            )
          })}
        </div>

        <div className="feedback-slot" aria-live="polite" aria-atomic="true">
          {isAnswered && (
            <div className={`feedback ${isCorrect ? 'correct' : 'wrong'}`}>
              <strong>{isCorrect ? 'Respuesta correcta' : 'Respuesta incorrecta'}</strong>
              <span>
                {isCorrect
                  ? `Has seleccionado la opción ${selected}.`
                  : `La respuesta correcta es ${question.answer}: ${question.options[question.answer]}`}
              </span>
            </div>
          )}
        </div>

        <div className="controls">
          <button type="button" className="nav-btn secondary" onClick={goPrev} disabled={current === 0}>
            Anterior
          </button>
          <button type="button" className="nav-btn" onClick={goNext} disabled={current === total - 1}>
            Siguiente
          </button>
        </div>

        <div className="footer-actions">
          <button type="button" className="reset-btn" onClick={handleReset}>
            Reiniciar test
          </button>
          <span className="jump">Pregunta original {question.id} · {answeredCount} respondidas</span>
        </div>
      </main>
    </div>
  )
}

export default App
