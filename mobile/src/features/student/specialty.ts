import { competencies, type Competency } from './questionnaire.ts';
import type { CompetencyScores } from './competencyProfile.ts';

// Matches the API enum: ORGANISATION (British spelling), not ORGANIZATION.
export const specialtyLabels: Record<Competency, string> = {
  PROGRAMMING: 'Coder',
  MATHEMATICS_AND_LOGIC: 'Estratega',
  DATABASES: 'Arquiteto de Dados',
  DESIGN_AND_UX: 'Designer',
  COMMUNICATION: 'Comunicador',
  ORGANISATION_AND_LEADERSHIP: 'Coordenador',
};

export function deriveSpecialty(scores?: CompetencyScores | null, unknown: readonly Competency[] = []) {
  const known = competencies.map(({ key }, order) => ({ key, order, score: scores?.[key] }))
    .filter((entry): entry is { key: Competency; order: number; score: number } =>
      !unknown.includes(entry.key) && typeof entry.score === 'number' && Number.isFinite(entry.score) && entry.score >= 0 && entry.score <= 100)
    .sort((a, b) => b.score - a.score || a.order - b.order);
  const primary = known[0] ?? null;
  const secondary = known[1] ?? null;
  const tied = !!secondary && (primary?.score === secondary.score || known[2]?.score === secondary.score);
  return { primary, secondary, tied };
}
