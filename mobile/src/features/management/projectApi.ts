import { requestJson } from '../student/studentApi.ts';
import { apiId, decodeUser } from '../admin/adminApi.ts';
function object(value: unknown): Record<string, unknown> { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Projeto inválido no servidor.'); return value as Record<string, unknown>; }
function integer(value: unknown) { if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Valor de projeto inválido.'); return value; }
export type OfficialProject = { id: string; name: string; groupSize: number; groupCount: number; studentCount: number };
export async function listOfficialProjects(teacherId: string): Promise<OfficialProject[]> {
  const raw = await requestJson(`/api/projects?teacherId=${apiId(teacherId)}`, { method: 'GET' });
  if (!Array.isArray(raw)) throw new Error('Lista de projetos inválida.');
  return raw.map((entry) => { const p = object(entry); if (typeof p.name !== 'string') throw new Error('Nome de projeto inválido.'); return { id: apiId(String(integer(p.id))), name: p.name, groupSize: integer(p.groupSize), groupCount: integer(p.groupCount), studentCount: integer(p.studentCount) }; });
}
export async function readOfficialProject(id: string) {
  const p = object(await requestJson(`/api/projects/${apiId(id)}`, { method: 'GET' }));
  if (String(p.id) !== id || typeof p.name !== 'string' || !Array.isArray(p.groups)) throw new Error('Detalhe de projeto inválido.');
  return { id, name: p.name, teacher: decodeUser(p.teacher, 'TEACHER'), description: typeof p.description === 'string' ? p.description : '', groups: p.groups.map((raw) => { const group = object(raw); if (!Array.isArray(group.members) || typeof group.name !== 'string') throw new Error('Grupo inválido.'); return { id: apiId(String(integer(group.id))), name: group.name, members: group.members.map((member) => decodeUser(member, 'STUDENT')) }; }) };
}
