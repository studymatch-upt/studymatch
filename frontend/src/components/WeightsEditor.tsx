import { useId, useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { COMPETENCIES, weightsError } from '../competencies'
import type { Competency, CompetencyMap } from '../types'

interface Props {
  /** The project's effective weights. Remount the editor (change its key) when they change. */
  weights: CompetencyMap
  onSave: (weights: CompetencyMap) => Promise<void>
  /** Back to six equal weights. */
  onReset: () => Promise<void>
}

type Draft = Record<Competency, string>

function toDraft(weights: CompetencyMap): Draft {
  return Object.fromEntries(COMPETENCIES.map((c) => [c.key, String(weights[c.key] ?? 0)])) as Draft
}

function parse(draft: Draft): CompetencyMap {
  return Object.fromEntries(
    COMPETENCIES.map((c) => [c.key, draft[c.key].trim() === '' ? 0 : Number(draft[c.key])]),
  )
}

/**
 * How much each competency matters for this project. The matching strategy ranks students by
 * S = Σ weight × score / Σ weight, and a competency with 25% or more of the total weight is
 * "important": every group should have a member scoring 60+ in it.
 */
export function WeightsEditor({ weights, onSave, onReset }: Props) {
  const ids = useId()
  const [draft, setDraft] = useState<Draft>(() => toDraft(weights))
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const parsed = parse(draft)
  const total = COMPETENCIES.reduce((sum, c) => {
    const w = parsed[c.key] ?? 0
    return Number.isFinite(w) && w > 0 ? sum + w : sum
  }, 0)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(undefined)
    try {
      await action()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the weights. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const problem = weightsError(parsed)
    if (problem) {
      setError(problem)
      return
    }
    void run(() => onSave(parsed))
  }

  return (
    <form className="weights" onSubmit={handleSubmit} noValidate aria-label="Competency weights">
      <table className="table compact">
        <thead>
          <tr>
            <th scope="col">Competency</th>
            <th scope="col">Weight (0–1)</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {COMPETENCIES.map((c) => {
            const value = parsed[c.key] ?? 0
            const share = total > 0 && Number.isFinite(value) && value > 0 ? value / total : 0
            return (
              <tr key={c.key}>
                <td>
                  <label htmlFor={`${ids}-${c.key}`}>{c.label}</label>
                </td>
                <td>
                  <input
                    id={`${ids}-${c.key}`}
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={draft[c.key]}
                    onChange={(e) => setDraft((d) => ({ ...d, [c.key]: e.target.value }))}
                    className="weight-input"
                  />
                </td>
                <td className={share >= 0.25 ? 'important' : 'muted'}>
                  {Math.round(share * 100)}%{share >= 0.25 && ' · important'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="hint">
        A competency with 25% or more of the total weight is important: every group should have a
        member scoring 60 or more in it.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save weights'}
        </button>
        <button type="button" className="button" disabled={busy} onClick={() => void run(onReset)}>
          Reset to equal weights
        </button>
      </div>
    </form>
  )
}
