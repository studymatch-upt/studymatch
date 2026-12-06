import type { Competency, CompetencyMap } from './types'

/** Display order and labels, matching the backend enum order. */
export const COMPETENCIES: { key: Competency; label: string }[] = [
  { key: 'PROGRAMMING', label: 'Programming' },
  { key: 'MATHEMATICS_AND_LOGIC', label: 'Mathematics & logic' },
  { key: 'DATABASES', label: 'Databases' },
  { key: 'DESIGN_AND_UX', label: 'Design & UX' },
  { key: 'COMMUNICATION', label: 'Communication' },
  { key: 'ORGANISATION_AND_LEADERSHIP', label: 'Organisation & leadership' },
]

export function competencyLabel(key: Competency): string {
  return COMPETENCIES.find((c) => c.key === key)?.label ?? key
}

/** Competencies with a positive weight, in display order. */
export function weightedCompetencies(weights: CompetencyMap): Competency[] {
  return COMPETENCIES.map((c) => c.key).filter((key) => (weights[key] ?? 0) > 0)
}

/** Same check as the backend's ProjectWeights.validate: each 0..1, at least one above 0. */
export function weightsError(weights: CompetencyMap): string | undefined {
  const values = COMPETENCIES.map((c) => weights[c.key] ?? 0)
  if (values.some((w) => !Number.isFinite(w) || w < 0 || w > 1)) {
    return 'Each weight must be between 0 and 1'
  }
  if (!values.some((w) => w > 0)) {
    return 'At least one competency needs a weight above 0'
  }
  return undefined
}

/** One decimal, the way the backend rounds explanation values. */
export function formatScore(value: number): string {
  return value.toFixed(1)
}
