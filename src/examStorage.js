export const STORAGE_KEY = 'opodacil-exam-v1'
export const QUESTION_COUNT = 50
export const DURATION_SECONDS = 90 * 60

export function clearExam() {
  localStorage.removeItem(STORAGE_KEY)
}

export function hasUnfinishedExam() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return false
    const parsed = JSON.parse(raw)
    return Boolean(
      parsed &&
        parsed.finished === false &&
        Array.isArray(parsed.order) &&
        parsed.order.length === QUESTION_COUNT,
    )
  } catch {
    return false
  }
}
