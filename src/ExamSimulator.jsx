import { useEffect, useMemo, useRef, useState } from 'react'
import { DURATION_SECONDS, QUESTION_COUNT, STORAGE_KEY } from './examStorage.js'

const LETTERS = ['A', 'B', 'C', 'D']
const SCORE_FORMAT = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function shuffle(ids) {
  const array = [...ids]
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[array[i], array[j]] = [array[j], array[i]]
  }
  return array
}

function newExam(allIds) {
  return {
    order: shuffle(allIds).slice(0, QUESTION_COUNT),
    answers: {},
    doubts: {},
    current: 0,
    deadline: Date.now() + DURATION_SECONDS * 1000,
    finished: false,
  }
}

function loadExam(allIds) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const order = Array.isArray(parsed.order)
      ? parsed.order.filter((id, index) => allIds.includes(id) && parsed.order.indexOf(id) === index)
      : []
    if (order.length !== QUESTION_COUNT) return null
    return {
      order,
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      doubts: parsed.doubts && typeof parsed.doubts === 'object' ? parsed.doubts : {},
      current: Number.isInteger(parsed.current)
        ? Math.min(Math.max(parsed.current, 0), order.length - 1)
        : 0,
      deadline: Number.isFinite(parsed.deadline)
        ? parsed.deadline
        : Date.now() + DURATION_SECONDS * 1000,
      finished: parsed.finished === true,
    }
  } catch {
    return null
  }
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

export default function ExamSimulator({ questions, onExit }) {
  const allIds = useMemo(() => questions.map((q) => q.id), [questions])
  const questionById = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions])
  const saved = useMemo(() => loadExam(allIds), [allIds])

  const [order, setOrder] = useState(() => (saved ? saved.order : newExam(allIds).order))
  const [answers, setAnswers] = useState(() => (saved ? saved.answers : {}))
  const [doubts, setDoubts] = useState(() => (saved ? saved.doubts : {}))
  const [current, setCurrent] = useState(() => (saved ? saved.current : 0))
  const [deadline, setDeadline] = useState(() =>
    saved ? saved.deadline : Date.now() + DURATION_SECONDS * 1000,
  )
  const [manualFinish, setManualFinish] = useState(() => (saved ? saved.finished : false))
  const [now, setNow] = useState(() => Date.now())
  const [showUnansweredDialog, setShowUnansweredDialog] = useState(false)
  const [doubtsFirst, setDoubtsFirst] = useState(true)

  const examHeadingRef = useRef(null)
  const resultsHeadingRef = useRef(null)
  const dialogRef = useRef(null)

  const examQuestions = useMemo(
    () => order.map((id) => questionById.get(id)).filter(Boolean),
    [order, questionById],
  )
  const question = examQuestions[current]
  const selected = question ? answers[question.id] : undefined
  const isDoubt = question ? Boolean(doubts[question.id]) : false
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000))
  const isFinished = manualFinish || remaining === 0
  const answeredCount = useMemo(
    () => order.filter((id) => typeof answers[id] === 'string').length,
    [order, answers],
  )
  const correctCount = useMemo(
    () => order.filter((id) => answers[id] === questionById.get(id)?.answer).length,
    [order, answers, questionById],
  )
  const unanswered = useMemo(
    () =>
      order.reduce((list, id, index) => {
        if (typeof answers[id] !== 'string') list.push({ id, index })
        return list
      }, []),
    [order, answers],
  )
  const unansweredCount = unanswered.length
  const wrongCount = answeredCount - correctCount
  const progress = order.length > 0 ? Math.round((answeredCount / order.length) * 100) : 0
  const doubtCount = useMemo(
    () => order.filter((id) => Boolean(doubts[id])).length,
    [order, doubts],
  )

  // Entradas de revisión con su número original; orden estable (dudas/falladas primero).
  const reviewEntries = useMemo(() => {
    const entries = examQuestions.map((item, index) => {
      const chosen = answers[item.id]
      const isCorrect = chosen === item.answer
      const isDoubt = Boolean(doubts[item.id])
      return { item, index, chosen, isCorrect, isDoubt }
    })
    if (!doubtsFirst) return entries
    const rank = (entry) => (entry.isDoubt || !entry.isCorrect ? 0 : 1)
    return [...entries].sort((a, b) => rank(a) - rank(b) || a.index - b.index)
  }, [examQuestions, answers, doubts, doubtsFirst])
  const flaggedCount = useMemo(
    () => reviewEntries.filter((entry) => entry.isDoubt || !entry.isCorrect).length,
    [reviewEntries],
  )

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ order, answers, doubts, current, deadline, finished: isFinished }),
    )
  }, [order, answers, doubts, current, deadline, isFinished])

  useEffect(() => {
    if (isFinished) return undefined
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [isFinished])

  useEffect(() => {
    const heading = isFinished ? resultsHeadingRef.current : examHeadingRef.current
    heading?.focus()
  }, [isFinished])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (showUnansweredDialog && !dialog.open) dialog.showModal()
    if (!showUnansweredDialog && dialog.open) dialog.close()
  }, [showUnansweredDialog])

  function handleSelect(letter) {
    if (!question || isFinished) return
    setAnswers((prev) => ({ ...prev, [question.id]: letter }))
  }

  function handleToggleDoubt() {
    if (!question || isFinished) return
    setDoubts((prev) => {
      const next = { ...prev }
      if (next[question.id]) delete next[question.id]
      else next[question.id] = true
      return next
    })
  }

  function goToQuestion(index) {
    setCurrent(Math.min(Math.max(index, 0), order.length - 1))
  }

  function handleFinish() {
    if (unansweredCount > 0) {
      setShowUnansweredDialog(true)
      return
    }
    setManualFinish(true)
  }

  function handleRestart() {
    if (!window.confirm('¿Empezar un simulacro nuevo? Se borrarán las respuestas actuales.')) return
    localStorage.removeItem(STORAGE_KEY)
    const next = newExam(allIds)
    setOrder(next.order)
    setAnswers(next.answers)
    setDoubts(next.doubts)
    setCurrent(next.current)
    setDeadline(next.deadline)
    setManualFinish(false)
    setNow(Date.now())
  }

  function handleExit() {
    if (!isFinished && !window.confirm('¿Salir del simulacro? Se borrará el progreso.')) return
    onExit()
  }

  if (isFinished) {
    return (
      <div className="app">
        <header className="header">
          <p className="eyebrow">Servicio Canario de la Salud</p>
          <h1 tabIndex={-1} ref={resultsHeadingRef}>Resultado del simulacro</h1>
          <p className="subtitle">Has acertado {correctCount} de {order.length} preguntas.</p>
          {unansweredCount > 0 && (
            <p className="exam-warning" role="status">
              No respondiste {unansweredCount} {unansweredCount === 1 ? 'pregunta' : 'preguntas'}.
            </p>
          )}
          <div className="stats" aria-label="Resultado del examen">
            <div className="stat">
              <span className="stat-label">Aciertos</span>
              <span className="stat-value">{correctCount}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Fallos</span>
              <span className="stat-value">{wrongCount}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Sin responder</span>
              <span className="stat-value">{unansweredCount}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Nota</span>
              <span className="stat-value">
                {SCORE_FORMAT.format((correctCount / order.length) * 10)}/10
              </span>
            </div>
          </div>
        </header>

        <main className="card">
          <h2 className="review-title">Revisión de respuestas</h2>
          <label className="doubt-toggle results-order-toggle">
            <input
              type="checkbox"
              checked={doubtsFirst}
              onChange={(event) => setDoubtsFirst(event.target.checked)}
            />
            <span>Mostrar primero las dudas y falladas</span>
          </label>
          <p className="visually-hidden" role="status">
            {doubtsFirst
              ? `Orden: dudas y falladas primero, ${flaggedCount} preguntas arriba`
              : `Orden original del examen, ${order.length} preguntas`}
          </p>
          <ol className="review-list">
            {reviewEntries.map(({ item, index, chosen, isCorrect, isDoubt }) => {
              return (
                <li key={item.id} className={`review-item ${isCorrect ? 'correct' : 'wrong'}`}>
                  <strong className="review-heading">
                    {`Pregunta ${index + 1} · original ${item.id}`}
                    {isDoubt && <span className="review-status review-doubt">Duda</span>}
                    <span className="review-status">
                      {isCorrect ? 'Acertada' : chosen ? 'Fallada' : 'Sin responder'}
                    </span>
                  </strong>
                  <p className="review-question">{item.question}</p>
                  <ul className="review-options">
                    {LETTERS.map((letter) => {
                      const isAnswer = letter === item.answer
                      const isChosen = letter === chosen
                      const classes = ['review-option']
                      if (isAnswer) classes.push('correct-answer')
                      if (isChosen) classes.push('chosen-answer')
                      return (
                        <li key={letter} className={classes.join(' ')}>
                          <span className="option-letter" aria-hidden="true">{letter}</span>
                          <span className="option-text">{item.options[letter] || ''}</span>
                          {(isAnswer || isChosen) && (
                            <span className="review-option-label">
                              {isAnswer && isChosen
                                ? 'Tu respuesta · Correcta'
                                : isAnswer
                                  ? 'Correcta'
                                  : 'Tu respuesta'}
                            </span>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </li>
              )
            })}
          </ol>
        </main>

        <div className="results-actions">
          <button type="button" className="nav-btn secondary" onClick={handleExit}>
            Volver al estudio
          </button>
          <button type="button" className="nav-btn" onClick={handleRestart}>
            Repetir simulacro
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="header">
        <p className="eyebrow">Servicio Canario de la Salud</p>
        <h1 tabIndex={-1} ref={examHeadingRef}>Simulacro de examen</h1>
        <p className="subtitle">
          {QUESTION_COUNT} preguntas aleatorias en {DURATION_SECONDS / 60} minutos. Las respuestas no
          se corrigen hasta terminar.
        </p>
        <div className="stats" aria-label="Estado del examen">
          <div className="stat">
            <span className="stat-label">Tiempo restante</span>
            <span
              className={`stat-value exam-timer ${remaining <= 300 ? 'urgent' : ''}`}
              aria-label={`${Math.floor(remaining / 60)} minutos y ${remaining % 60} segundos restantes`}
            >
              {formatTime(remaining)}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Respondidas</span>
            <span className="stat-value">{answeredCount}/{order.length}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Progreso</span>
            <span className="stat-value">{progress}%</span>
          </div>
          <div className="stat">
            <span className="stat-label">Dudas</span>
            <span className="stat-value">{doubtCount}</span>
          </div>
        </div>
        {remaining <= 300 && (
          <p className="exam-warning" role="status">¡Quedan menos de 5 minutos!</p>
        )}
        <div
          className="progress"
          role="progressbar"
          aria-label="Progreso de preguntas respondidas"
          aria-valuenow={answeredCount}
          aria-valuemin={0}
          aria-valuemax={order.length}
        >
          <div className="progress-bar" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <main className="card">
        <div className="question-meta">
          <span className="badge">Pregunta {current + 1} de {order.length}</span>
          {selected && <span className="badge badge-muted">Respondida</span>}
          <label className="doubt-toggle">
            <input type="checkbox" checked={isDoubt} onChange={handleToggleDoubt} />
            <span>Duda</span>
          </label>
          <div className="jump-control">
            <label htmlFor="exam-question-jump">Ir a pregunta</label>
            <select
              id="exam-question-jump"
              name="exam-question"
              className="question-select"
              value={current}
              onChange={(event) => goToQuestion(Number(event.target.value))}
            >
              {examQuestions.map((item, index) => (
                <option key={item.id} value={index}>
                  {`Pregunta ${index + 1}${answers[item.id] ? ' · Respondida' : ''}${doubts[item.id] ? ' · Duda' : ''}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <h2 className="question">{question.question}</h2>

        <div className="options" role="radiogroup" aria-label={`Opciones para la pregunta ${current + 1}`}>
          {LETTERS.map((letter) => (
            <button
              key={letter}
              type="button"
              className={`option ${selected === letter ? 'selected' : ''}`}
              role="radio"
              aria-checked={selected === letter}
              onClick={() => handleSelect(letter)}
            >
              <span className="option-letter" aria-hidden="true">{letter}</span>
              <span className="option-text">{question.options[letter] || ''}</span>
            </button>
          ))}
        </div>

        <div className="controls">
          <button
            type="button"
            className="nav-btn secondary"
            onClick={() => goToQuestion(current - 1)}
            disabled={current === 0}
          >
            Anterior
          </button>
          <button
            type="button"
            className="nav-btn"
            onClick={() => goToQuestion(current + 1)}
            disabled={current === order.length - 1}
          >
            Siguiente
          </button>
        </div>

        <div className="footer-actions">
          <button type="button" className="reset-btn" onClick={handleExit}>
            Salir del simulacro
          </button>
          <button type="button" className="exam-finish-btn" onClick={handleFinish}>
            Finalizar examen
          </button>
        </div>
      </main>

      <dialog
        className="confirm-dialog"
        ref={dialogRef}
        aria-labelledby="unanswered-title"
        onClose={() => setShowUnansweredDialog(false)}
      >
        <h1 id="unanswered-title">Preguntas sin responder</h1>
        <p>
          Tienes {unansweredCount} {unansweredCount === 1 ? 'pregunta' : 'preguntas'} sin responder.
          Puedes ir a ellas antes de finalizar:
        </p>
        <div className="unanswered-list">
          {unanswered.map(({ id, index }) => (
            <button
              type="button"
              className="missed-chip"
              key={id}
              onClick={() => {
                setShowUnansweredDialog(false)
                goToQuestion(index)
              }}
            >
              {`Pregunta ${index + 1}`}
            </button>
          ))}
        </div>
        <div className="dialog-actions">
          <button
            type="button"
            className="nav-btn secondary"
            autoFocus
            onClick={() => setShowUnansweredDialog(false)}
          >
            Seguir respondiendo
          </button>
          <button
            type="button"
            className="nav-btn"
            onClick={() => {
              setShowUnansweredDialog(false)
              setManualFinish(true)
            }}
          >
            Finalizar de todos modos
          </button>
        </div>
      </dialog>
    </div>
  )
}
