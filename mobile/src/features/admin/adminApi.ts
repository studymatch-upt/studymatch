import { ApiHttpError, requestJson } from '../student/studentApi.ts';
import { competencies, type Competency } from '../student/questionnaire.ts';
import type { AdminUser, AdminCourseUnit, AcademicWeights } from './adminModel.ts';

export function adminError(error: unknown, operation: 'read' | 'teacher' | 'course' | 'delete' = 'read') {
  if (error instanceof ApiHttpError) {
    if (error.status === 409 && operation === 'read') return 'Os dados entraram em conflito. Atualiza a lista.';
    if (error.status === 409) return operation === 'delete' ? 'Não é possível eliminar esta cadeira porque existem registos académicos associados.' : operation === 'teacher' ? 'Este email já está associado a um utilizador.' : 'Já existe uma cadeira com este código.';
    if (error.status === 404) return operation === 'teacher' ? 'O professor já não existe.' : operation === 'course' || operation === 'delete' ? 'A cadeira já não existe.' : 'O recurso pedido não está disponível.';
    if (error.status === 400) return 'Os dados não são válidos. Revê os campos indicados antes de tentar novamente.';
    if (error.status === 401 || error.status === 403) return 'Não tens autorização para consultar ou alterar estes dados.';
    return 'O servidor não conseguiu concluir o pedido. Tenta novamente.';
  }
  return error instanceof Error ? error.message : 'Não foi possível comunicar com o servidor.';
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Resposta inválida do servidor.');
  return value as Record<string, unknown>;
}
function identifier(value: unknown) { if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) throw new Error('Identificador inválido do servidor.'); return String(value); }
export function apiId(id: string) { if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) throw new Error('Este identificador não pertence ao servidor.'); return id; }
export function decodeUser(value: unknown, role: AdminUser['role']): AdminUser {
  const item = record(value);
  if (typeof item.name !== 'string' || typeof item.email !== 'string' || (item.role !== undefined && item.role !== role)) throw new Error('Dados de utilizador inválidos no servidor.');
  return { id: identifier(item.id), name: item.name, email: item.email, role, ...(role === 'STUDENT' ? { studentNumber: typeof item.studentNumber === 'string' ? item.studentNumber : null, curricularYear: typeof item.curricularYear === 'number' ? item.curricularYear : null } : {}) };
}
export function decodeWeights(value: unknown, maximum: number): AcademicWeights {
  const weights = record(value);
  const result: AcademicWeights = {};
  for (const [key, weight] of Object.entries(weights)) {
    if (!competencies.some((competency) => competency.key === key) || typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0 || weight > maximum || maximum === 1 && weight === 0) throw new Error('Pesos de competências inválidos no servidor.');
    result[key as Competency] = weight;
  }
  return result;
}
export function decodeCourseUnit(value: unknown): AdminCourseUnit {
  const item = record(value);
  if (typeof item.code !== 'string' || typeof item.name !== 'string' || !Number.isInteger(item.curricularYear) || Number(item.curricularYear) < 1 || Number(item.curricularYear) > 5 || ![1, 2].includes(item.semester as number)) throw new Error('Dados de cadeira inválidos no servidor.');
  return { id: identifier(item.id), code: item.code, name: item.name, curricularYear: Number(item.curricularYear), semester: Number(item.semester), competencyWeights: decodeWeights(item.competencyWeights, 1) };
}
async function list<T>(path: string, decode: (value: unknown) => T): Promise<T[]> {
  const value = await requestJson(path, { method: 'GET' });
  if (!Array.isArray(value)) throw new Error('Lista inválida do servidor.');
  return value.map(decode);
}
export const listAdminStudents = () => list('/api/students', (value) => decodeUser(value, 'STUDENT'));
export const listAdminTeachers = () => list('/api/users?role=TEACHER', (value) => decodeUser(value, 'TEACHER'));
export const listAdminCourseUnits = () => list('/api/course-units', decodeCourseUnit);
export async function readStudentSpecialty(id: string) {
  const value = record(await requestJson(`/api/students/${apiId(id)}/profile`, { method: 'GET' }));
  if (String(value.studentId) !== id || !Array.isArray(value.unknownCompetencies)) throw new Error('Perfil inesperado do servidor.');
  return { scores: decodeWeights(value.scores, 100), unknown: value.unknownCompetencies.filter((key): key is Competency => competencies.some((item) => item.key === key)) };
}
