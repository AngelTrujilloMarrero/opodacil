import { useEffect, useMemo, useState } from 'react'
import questionsData from './questions.json'
import './App.css'

const STORAGE_KEY = 'opodacil-quiz-v1'
const LETTERS = ['A', 'B', 'C', 'D']

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return {
      current: Number.isInteger(parsed.current) ? parsed.current : 0,
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
    }
  } catch {
    return null
  }
}

function App() {
  const questions = questionsData
  const saved = useMemo(() => loadSavedState(), [])
  const [current, setCurrent] = useState(() => {
    const index = saved?.current ?? 0
    return Math.min(Math.max(index, 0), questions.length - 1)
  })
  const [answers, setAnswers] = useState(() => saved?.answers ?? {})

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ current, answers }))
  }, [current, answers])

  const total = questions.length
  const question = questions[current]
  const selected = answers[question.id]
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

  const progress = total > 0 ? Math.round((answeredCount / total) * 100) : 0

  function handleSelect(letter) {
    if (answers[question.id]) return
    setAnswers((prev) => ({ ...prev, [question.id]: letter }))
  }

  function goNext() {
    setCurrent((index) => Math.min(index + 1, total - 1))
  }

  function goPrev() {
    setCurrent((index) => Math.max(index - 1, 0))
  }

  function handleReset() {
    if (!window.confirm('¿Quieres reiniciar el test? Se borrarán tus respuestas.')) return
    setAnswers({})
    setCurrent(0)
    localStorage.removeItem(STORAGE_KEY)
  }

  return (
    <div className="app">
      <header className="header">
        <p className="eyebrow">Servicio Canario de la Salud</p>
        <h1>Auxiliar de Enfermería</h1>
        <p className="subtitle">
          Repertorio definitivo · {total} preguntas. Selecciona una respuesta para ver si es correcta.
        </p>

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
            <span className="stat-label">Progreso</span>
            <span className="stat-value">{progress}%</span>
          </div>
        </div>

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
          <span className="badge">Pregunta {current + 1} de {total}</span>
          {isAnswered && (
            <span className={`badge ${isCorrect ? '' : 'badge-muted'}`}>
              {isCorrect ? 'Acertada' : 'Fallada'}
            </span>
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
          <span className="jump">Pregunta {question.id} · {answeredCount} respondidas</span>
        </div>
      </main>
    </div>
  )
}

export default App
