import { apiId, decodeUser } from '../admin/adminApi.ts';
import { competencies, type Competency } from '../student/questionnaire.ts';
import { ApiHttpError, requestJson } from '../student/studentApi.ts';

type CompetencyValues = Partial<Record<Competency, number>>;
export type WeightDraft = Record<Competency, string>;

export type OfficialProject = {
  id: string;
  name: string;
  groupSize: number;
  groupCount: number;
  studentCount: number;
};

export type GenerationSummary = { id: string; generatedAt: string; groupCount: number };

type GroupExplanation = {
  competencyAverages: CompetencyValues;
  groupScore: number;
  overallScore: number;
  difference: number;
  strengths: Record<string, Competency>;
  missingCompetencies: Competency[];
  studentsWithoutData: string[];
};

type GeneratedMember = { id: string; name: string; scores: CompetencyValues };
export type GeneratedGroup = {
  id: string;
  number: number;
  name: string;
  members: GeneratedMember[];
  explanation: GroupExplanation | null;
};
export type Generation = {
  id: string;
  projectId: string;
  generatedAt: string;
  groups: GeneratedGroup[];
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Dados de projeto inválidos no servidor.');
  return value as Record<string, unknown>;
}

function list<T>(value: unknown, decode: (entry: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Error('Lista de projeto inválida no servidor.');
  return value.map(decode);
}

function integer(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Valor de projeto inválido.');
  return value;
}

function identifier(value: unknown) { return apiId(String(integer(value))); }

function text(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Nome de projeto ou grupo inválido.');
  return value;
}

function date(value: unknown) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new Error('Data de geração inválida.');
  return value;
}

function competency(value: unknown): Competency {
  const match = competencies.find(({ key }) => key === value);
  if (!match) throw new Error('Competência desconhecida no servidor.');
  return match.key;
}

function bounded(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error('Valor de competência inválido.');
  return value;
}

function numericCompetencies(value: unknown, max: number): CompetencyValues {
  return Object.fromEntries(Object.entries(object(value)).map(([key, amount]) => [competency(key), bounded(amount, 0, max)]));
}

function decodeProject(raw: unknown, id: string) {
  const project = object(raw);
  if (identifier(project.id) !== id) throw new Error('O servidor devolveu outro projeto.');
  const hasGenerations = project.students !== undefined || project.competencyWeights !== undefined;
  return {
    id,
    name: text(project.name),
    groupSize: project.groupSize === undefined ? null : integer(project.groupSize),
    teacher: decodeUser(project.teacher, 'TEACHER'),
    description: typeof project.description === 'string' ? project.description : '',
    students: hasGenerations ? list(project.students, (student) => decodeUser(student, 'STUDENT')) : null,
    competencyWeights: hasGenerations ? numericCompetencies(project.competencyWeights, 1) : null,
    groups: list(project.groups, (raw) => {
      const group = object(raw);
      return { id: identifier(group.id), name: text(group.name), members: list(group.members, (member) => decodeUser(member, 'STUDENT')) };
    }),
  };
}

export type OfficialProjectDetail = ReturnType<typeof decodeProject>;

function decodeExplanation(raw: unknown): GroupExplanation | null {
  if (raw === null) return null;
  const value = object(raw);
  return {
    competencyAverages: numericCompetencies(value.competencyAverages, 100),
    groupScore: bounded(value.groupScore, 0, 100),
    overallScore: bounded(value.overallScore, 0, 100),
    difference: bounded(value.difference, -100, 100),
    strengths: Object.fromEntries(Object.entries(object(value.strengths)).map(([id, key]) => [apiId(id), competency(key)])),
    missingCompetencies: list(value.missingCompetencies, competency),
    studentsWithoutData: list(value.studentsWithoutData, identifier),
  };
}

function decodeGeneration(raw: unknown, projectId: string, generationId?: string): Generation {
  const value = object(raw);
  const id = identifier(value.id);
  if (identifier(value.projectId) !== projectId || (generationId && id !== generationId)) throw new Error('O servidor devolveu outra geração.');
  return {
    id,
    projectId,
    generatedAt: date(value.generatedAt),
    groups: list(value.groups, (rawGroup) => {
      const group = object(rawGroup);
      return {
        id: identifier(group.id),
        number: integer(group.number),
        name: text(group.name),
        members: list(group.members, (rawMember) => {
          const member = object(rawMember);
          return { id: identifier(member.id), name: text(member.name), scores: numericCompetencies(member.scores, 100) };
        }),
        explanation: decodeExplanation(group.explanation),
      };
    }),
  };
}

export async function listOfficialProjects(teacherId: string): Promise<OfficialProject[]> {
  const raw = await requestJson(`/api/projects?teacherId=${apiId(teacherId)}`, { method: 'GET' });
  return list(raw, (entry) => {
    const project = object(entry);
    return { id: identifier(project.id), name: text(project.name), groupSize: integer(project.groupSize), groupCount: integer(project.groupCount), studentCount: integer(project.studentCount) };
  });
}

export async function readOfficialProject(id: string) {
  return decodeProject(await requestJson(`/api/projects/${apiId(id)}`, { method: 'GET' }), id);
}

export async function createOfficialProject(project: {
  name: string; description: string; teacherId: string; studentIds: string[]; competencyWeights: CompetencyValues | null; groupSize?: number;
}) {
  const raw = await requestJson('/api/projects', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...project, teacherId: Number(apiId(project.teacherId)), studentIds: project.studentIds.map((id) => Number(apiId(id))) }),
  });
  return decodeProject(raw, identifier(object(raw).id));
}

export async function saveProjectWeights(id: string, competencyWeights: CompetencyValues | null) {
  const raw = await requestJson(`/api/projects/${apiId(id)}/weights`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ competencyWeights }),
  });
  return decodeProject(raw, id);
}

export async function listGenerations(projectId: string): Promise<GenerationSummary[]> {
  const raw = await requestJson(`/api/projects/${apiId(projectId)}/generations`, { method: 'GET' });
  return list(raw, (entry) => {
    const generation = object(entry);
    return { id: identifier(generation.id), generatedAt: date(generation.generatedAt), groupCount: integer(generation.groupCount) };
  });
}

export async function generateGroups(projectId: string): Promise<Generation> {
  return decodeGeneration(await requestJson(`/api/projects/${apiId(projectId)}/generations`, { method: 'POST' }), projectId);
}

export async function readGeneration(projectId: string, generationId: string): Promise<Generation> {
  return decodeGeneration(await requestJson(`/api/projects/${apiId(projectId)}/generations/${apiId(generationId)}`, { method: 'GET' }), projectId, generationId);
}

export async function readProjectGroups(projectId: string) {
  const history = await listGenerations(projectId);
  const current = history[0] ? await readGeneration(projectId, history[0].id) : null;
  return { history, current };
}

type GenerationResult = { history: GenerationSummary[]; current: Generation; created: boolean };
const pendingGenerations = new Map<string, Promise<GenerationResult>>();

export function openOrGenerateGroups(projectId: string): Promise<GenerationResult> {
  const pending = pendingGenerations.get(projectId);
  if (pending) return pending;

  const request = readProjectGroups(projectId).then(async ({ history, current }) => {
    if (current) return { history, current, created: false };
    const generated = await generateGroups(projectId);
    return {
      history: [{ id: generated.id, generatedAt: generated.generatedAt, groupCount: generated.groups.length }],
      current: generated, created: true,
    };
  }).finally(() => pendingGenerations.delete(projectId));
  pendingGenerations.set(projectId, request);
  return request;
}

export function toWeightDraft(weights: CompetencyValues): WeightDraft {
  return Object.fromEntries(competencies.map(({ key }) => [key, String(Number(((weights[key] ?? 0) * 100).toPrecision(15)))])) as WeightDraft;
}

export function parseWeightDraft(draft: WeightDraft): CompetencyValues {
  const entries = competencies.map(({ key }) => {
    const input = draft[key].trim().replace(',', '.');
    const value = Number(input);
    if (!/^\d+(?:\.\d+)?$/.test(input) || !Number.isFinite(value) || value > 100) throw new Error('Preenche cada peso com um valor entre 0 e 100.');
    return [key, value / 100] as const;
  });
  if (!entries.some(([, value]) => value > 0)) throw new Error('Define pelo menos um peso acima de 0%.');
  return Object.fromEntries(entries);
}

export function generationError(cause: unknown) {
  if (!(cause instanceof ApiHttpError)) return 'Não foi possível confirmar a geração. Atualiza o histórico antes de repetir o pedido.';
  if (cause.status === 422) return 'O servidor recusou a geração. Confirma os pesos e se os alunos podem ser distribuídos em grupos de 4 e 5.';
  if (cause.status === 404) return 'O projeto já não está disponível.';
  return 'O servidor não confirmou a geração. Atualiza o histórico antes de repetir o pedido.';
}
