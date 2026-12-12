import { deriveSpecialty, specialtyLabels } from '../student/specialty.ts';
import { type Competency } from '../student/questionnaire.ts';

export type AdminRole = 'STUDENT' | 'TEACHER' | 'ADMIN';
export type AcademicWeights = Partial<Record<Competency, number>>;
export type AdminUser = { id: string; name: string; email: string; role: AdminRole; officialId?: string; studentNumber?: string | null; curricularYear?: number | null; degree?: string };
export type AdminCourseUnit = { id: string; code: string; name: string; curricularYear: number; semester: number; competencyWeights: AcademicWeights; hasAcademicRecords?: boolean };
// Association is deliberately separate from User/CourseUnit DTOs; neither exposes it yet.
export type TeachingAssignment = { teacherId: string; unitId: string; academicYear: string };
export type AdminResource<T> = { status: 'loading' | 'ready' | 'error' | 'unsupported'; items: T[]; error?: string };
export const roleLabels: Record<AdminRole, string> = { STUDENT: 'Alunos', TEACHER: 'Professores', ADMIN: 'Administradores' };
export const capabilities = { adminList: false, courseCreate: true, courseUpdate: false, courseDelete: false, teacherCreate: false, teacherUpdate: false, teachingAssignments: false } as const;
export function searchUsers(users: AdminUser[], role: AdminRole, query: string) {
  const search = query.trim().toLocaleLowerCase('pt-PT');
  return users.filter((user) => user.role === role && `${user.name} ${user.email} ${user.studentNumber ?? ''}`.toLocaleLowerCase('pt-PT').includes(search));
}
export function principalSpecialty(scores: AcademicWeights, unknown: Competency[] = []) {
  const { primary, secondary, tied } = deriveSpecialty(scores, unknown);
  return primary ? {
    label: specialtyLabels[primary.key],
    complementary: secondary ? specialtyLabels[secondary.key] : null,
    tied,
  } : null;
}
export function createAdminPreview() {
  const users: AdminUser[] = [
    { id: 'demo-student', name: 'Aluno de demonstração', email: 'aluno@demo.studymatch.pt', role: 'STUDENT', studentNumber: 'DEMO-01', curricularYear: 2 },
    { id: 'demo-teacher', name: 'Professor de demonstração', email: 'professor@demo.studymatch.pt', role: 'TEACHER' },
    { id: 'demo-admin', name: 'Administrador de demonstração', email: 'admin@demo.studymatch.pt', role: 'ADMIN' },
  ];
  const units: AdminCourseUnit[] = [
    { id: 'demo-bd', code: 'BD', name: 'Bases de Dados', curricularYear: 2, semester: 1, competencyWeights: { DATABASES: 0.8, PROGRAMMING: 0.4 }, hasAcademicRecords: true },
    { id: 'demo-qs', code: 'QS', name: 'Qualidade de Software', curricularYear: 3, semester: 1, competencyWeights: { PROGRAMMING: 0.7, COMMUNICATION: 0.3 } },
    { id: 'demo-gp', code: 'GP', name: 'Gestão de Projetos', curricularYear: 3, semester: 2, competencyWeights: { ORGANISATION_AND_LEADERSHIP: 0.8, COMMUNICATION: 0.5 } },
  ];
  return { users, units, assignments: [] as TeachingAssignment[] };
}
