import { competencies, type Competency } from '../student/questionnaire.ts';
export type StaffRole = 'professor' | 'administrador';
export type Weights = Record<Competency, number>;
export type DemoUser = { id: string; name: string; email: string; role: StaffRole | 'aluno'; officialId?: string; active: boolean; degreeId: string; unitIds: string[]; scores: Weights | null };
export type ManagementData = { users: DemoUser[]; units: { id: string; name: string; code: string; year: number; semester: number; degreeId: string; weights: Weights }[]; degrees: { id: string; name: string }[]; competencies: { key: Competency; title: string; description: string }[] };
export const userRoleLabels = { aluno: 'Aluno', professor: 'Professor', administrador: 'Administrador' };
export function makeWeights(values = [30, 15, 20, 10, 15, 10]): Weights { return Object.fromEntries(competencies.map(({ key }, i) => [key, values[i]])) as Weights; }
export function validateWeights(weights: Weights) { const values = competencies.map(({ key }) => weights[key]); if (values.some((value) => !Number.isInteger(value) || value < 0 || value > 100) || values.reduce((a, b) => a + b, 0) !== 100) throw new Error('Os pesos do projeto devem somar 100%, com inteiros entre 0 e 100.'); }
export const teacherUnits = (data: ManagementData) => data.units.filter((unit) => data.users.find((user) => user.role === 'professor')?.unitIds.includes(unit.id));
