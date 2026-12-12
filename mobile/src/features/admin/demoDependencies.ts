import type { JoinRequest, SprintProject } from '../management/sprintModel.ts';
import type { TeachingAssignment } from './adminModel.ts';

export function assertAccountDeletion(id: string, assignments: TeachingAssignment[], projects: SprintProject[], requests: JoinRequest[]) {
  if (assignments.some(({ teacherId }) => teacherId === id)) throw new Error('Remove primeiro as cadeiras associadas a esta conta.');
  if (projects.some(({ teacherId, approvedIds }) => teacherId === id || approvedIds.includes(id))
    || requests.some(({ studentId }) => studentId === id)) {
    throw new Error('Esta conta tem projetos, inscrições ou pedidos associados.');
  }
}

export function assertCourseDependencies(id: string, assignments: TeachingAssignment[], projects: SprintProject[]) {
  if (assignments.some(({ unitId }) => unitId === id) || projects.some(({ unitId }) => unitId === id)) {
    throw new Error('Esta cadeira tem professores ou projetos associados.');
  }
}
