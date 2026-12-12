import type { AdminUser, AdminCourseUnit, TeachingAssignment } from './adminModel.ts';

export type TeacherFields = { name: string; email: string };
export type AssignmentDraft = Record<string, string[]>;
export function accountFields(input: TeacherFields, users: AdminUser[], id?: string): TeacherFields {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || name.length > 120) throw new Error('Introduz um nome completo com até 120 caracteres.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Introduz um email institucional válido.');
  if (users.some((user) => user.id !== id && user.email.toLowerCase() === email)) throw new Error('Este email já está associado a um utilizador.');
  return { name, email };
}
export function teacherFields(input: TeacherFields, users: AdminUser[], id?: string): TeacherFields {
  if (id && !users.some((user) => user.id === id && user.role === 'TEACHER')) throw new Error('O professor já não existe.');
  return accountFields(input, users, id);
}
export function addSelectedUnit(selected: string[], id: string, units: AdminCourseUnit[]) {
  if (!units.some((unit) => unit.id === id)) throw new Error('Escolhe uma cadeira disponível no catálogo.');
  if (selected.includes(id)) throw new Error('Esta cadeira já está selecionada.');
  return [...selected, id];
}
export const removeSelectedUnit = (selected: string[], id: string) => selected.filter((item) => item !== id);
export function assignmentDraft(assignments: TeachingAssignment[], teacherId: string): AssignmentDraft {
  const result: AssignmentDraft = {};
  for (const assignment of assignments.filter((item) => item.teacherId === teacherId)) result[assignment.academicYear] = [...new Set([...(result[assignment.academicYear] ?? []), assignment.unitId])];
  return result;
}
export function buildAssignments(teacherId: string, draft: AssignmentDraft, units: AdminCourseUnit[]): TeachingAssignment[] {
  return Object.entries(draft).flatMap(([academicYear, ids]) => {
    if (!ids.length) return [];
    const [start, end] = academicYear.split('/').map(Number);
    if (!/^\d{4}\/\d{4}$/.test(academicYear) || end !== start + 1) throw new Error('Seleciona um ano letivo válido para associar cadeiras.');
    if (new Set(ids).size !== ids.length || ids.some((id) => !units.some((unit) => unit.id === id))) throw new Error('Revê as cadeiras selecionadas; há duplicados ou cadeiras que já não existem.');
    return ids.map((unitId) => ({ teacherId, unitId, academicYear }));
  });
}
export function teacherUnitCount(assignments: TeachingAssignment[], teacherId: string) {
  return new Set(assignments.filter((item) => item.teacherId === teacherId).map((item) => item.unitId)).size;
}
