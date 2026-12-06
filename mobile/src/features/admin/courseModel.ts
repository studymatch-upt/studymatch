import { competencies } from '../student/questionnaire.ts';
import type { AcademicWeights, AdminCourseUnit } from './adminModel.ts';

export type CourseFields = { code: string; name: string; curricularYear: string; semester: string; weights: Record<string, string> };
export type CoursePayload = { code: string; name: string; curricularYear: number; semester: number; competencyWeights: AcademicWeights };
export function coursePayload(fields: CourseFields): CoursePayload {
  const code = fields.code.trim().toUpperCase();
  const name = fields.name.trim();
  if (!/^[A-Z0-9]{1,20}$/.test(code)) throw new Error('O código deve ter 1 a 20 letras ou algarismos, sem espaços.');
  if (!name || name.length > 120) throw new Error('Indica um nome com até 120 caracteres.');
  if (!/^[1-5]$/.test(fields.curricularYear)) throw new Error('Escolhe um ano curricular entre 1 e 5.');
  if (!/^[12]$/.test(fields.semester)) throw new Error('Escolhe o primeiro ou o segundo semestre.');
  const competencyWeights: AcademicWeights = {};
  for (const { key, title } of competencies) {
    const text = fields.weights[key]?.trim();
    if (!text) continue;
    if (!/^\d+([.,]\d+)?$/.test(text)) throw new Error(`Revê o peso de ${title}. Usa um número decimal entre 0 e 1.`);
    const value = Number(text.replace(',', '.'));
    if (value <= 0 || value > 1) throw new Error(`O peso de ${title} deve ser superior a 0 e no máximo 1. Deixa vazio para não associar.`);
    competencyWeights[key] = value;
  }
  if (!Object.keys(competencyWeights).length) throw new Error('Associa pelo menos uma competência com peso superior a 0.');
  return { code, name, curricularYear: Number(fields.curricularYear), semester: Number(fields.semester), competencyWeights };
}
export function filterCourses(units: AdminCourseUnit[], query: string, year: string, semester: string) {
  const search = query.trim().toLocaleLowerCase('pt-PT');
  return units.filter((unit) => `${unit.name} ${unit.code}`.toLocaleLowerCase('pt-PT').includes(search) && (year === 'all' || unit.curricularYear === Number(year)) && (semester === 'all' || unit.semester === Number(semester)));
}
export function validateUniqueCourse(units: AdminCourseUnit[], next: CoursePayload, id?: string) {
  if (units.some((unit) => unit.id !== id && unit.code.toUpperCase() === next.code.toUpperCase())) throw new Error('Já existe uma cadeira com este código.');
}
export function assertPreviewDeletion(unit: AdminCourseUnit) {
  if (unit.hasAcademicRecords) throw new Error('Não é possível eliminar esta cadeira porque existem registos académicos associados.');
}
