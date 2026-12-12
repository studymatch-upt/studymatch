import { makeWeights } from './model.ts';
import { fatimaEmail, fatimaId, officialAccountId, softwareQualityId } from './rolePreview.ts';
import { listOfficialProjects, readOfficialProject, type Generation } from './projectApi.ts';
import { effectiveRegistration, projectEvents, type JoinRequest, type SprintProject } from './sprintModel.ts';
import { competencies } from '../student/questionnaire.ts';

export const fatimaProjectName = 'Trabalho de Qualidade de Software';
export const fatimaProjectId = 'demo-qualidade-software';

export async function loadPreparedProject(teacherId: string, now = new Date()): Promise<SprintProject> {
  const summaries = await listOfficialProjects(teacherId);
  // The seeded project precedes any session copies with the same title.
  const template = summaries.filter(({ name }) => name === fatimaProjectName).sort((a, b) => Number(a.id) - Number(b.id))[0];
  if (!template) throw new Error('O projeto de demonstração da Fátima não está disponível.');
  const project = await readOfficialProject(template.id);
  if (project.teacher.id !== teacherId || project.teacher.email !== fatimaEmail || !project.students || !project.competencyWeights) {
    throw new Error('Os dados do projeto de demonstração são inválidos.');
  }
  const date = (days: number, hour: number) => {
    const at = new Date(now);
    at.setDate(at.getDate() + days);
    at.setHours(hour, 0, 0, 0);
    return at.toISOString();
  };
  const approvedIds = project.students.map(({ id }) => officialAccountId(id));
  const weights = project.competencyWeights;
  return {
    id: fatimaProjectId, templateId: project.id, teacherId: fatimaId, name: project.name, description: project.description,
    unitId: softwareQualityId, capacity: approvedIds.length, groupSize: project.groupSize ?? 5,
    registrationDeadline: date(7, 18), deliveryAt: date(10, 12), presentationAt: date(10, 15), location: '',
    weights: makeWeights(competencies.map(({ key }) => (weights[key] ?? 0) * 100)),
    stage: 'active', registration: 'open', approvedIds, proposal: [],
  };
}

export function sameParticipants(actual: string[], expected: string[]) {
  const unique = new Set(actual);
  return actual.length === expected.length && unique.size === actual.length
    && new Set(expected).size === expected.length && expected.every((id) => unique.has(id));
}

export function generationEligibility(registration: SprintProject['registration'], approvedIds: string[], roster: string[] | null) {
  if (registration !== 'closed') return 'Encerra as inscrições antes de gerar grupos.';
  if (!roster || !sameParticipants(roster.map(officialAccountId), approvedIds)) {
    return 'Os participantes aprovados não correspondem à lista do servidor. Atualiza o projeto antes de voltar a tentar.';
  }
  const count = roster.length;
  return count < 4 || Math.ceil(count / 5) * 4 > count
    ? 'O número de participantes não permite formar grupos de quatro ou cinco.' : null;
}

export function validGeneration(generation: Generation, roster: string[]) {
  return generation.groups.every(({ members }) => members.length === 4 || members.length === 5)
    && sameParticipants(generation.groups.flatMap(({ members }) => members.map(({ id }) => id)), roster);
}

export function publishGeneration(project: SprintProject, generation: Generation): SprintProject {
  if (project.officialId === generation.projectId && project.publication?.id === generation.id) return project;
  if (project.officialId !== generation.projectId || project.stage === 'completed' || project.publication
    || generationEligibility(project.registration, project.approvedIds, generation.groups.flatMap((group) => group.members.map(({ id }) => id)))
    || !generation.groups.every(({ members }) => members.length === 4 || members.length === 5)) {
    throw new Error('Esta geração não pode ser publicada para o projeto atual.');
  }
  return {
    ...project, registration: 'closed', stage: 'published', publication: generation,
    proposal: generation.groups.map(({ members }) => members.map(({ id }) => officialAccountId(id))),
  };
}

export function restoreProjectGroups(project: SprintProject, result: Generation): SprintProject {
  return publishGeneration({ ...project, registration: 'closed' }, result);
}

export function viewerProjectStatus(project: SprintProject, requests: JoinRequest[], studentId: string, now: number) {
  if (project.approvedIds.includes(studentId)) return 'accepted';
  const request = requests.find((item) => item.projectId === project.id && item.studentId === studentId);
  if (request) return request.status;
  return project.stage === 'active' && !project.officialId && effectiveRegistration(project, now) === 'open'
    && project.approvedIds.length < project.capacity ? 'open' : 'closed';
}

export function submitJoinRequest(project: SprintProject, requests: JoinRequest[], student: { id: string; name: string }, now: number) {
  if (viewerProjectStatus(project, requests, student.id, now) !== 'open') {
    throw new Error('Este projeto já não aceita um pedido para esta conta.');
  }
  return [...requests, {
    id: 'request:' + project.id + ':' + student.id, studentId: student.id, studentName: student.name, projectId: project.id,
    requestedAt: new Date(now).toISOString(), status: 'pending' as const,
  }];
}

export function studentGroups(projects: SprintProject[], studentId: string) {
  return projects.flatMap((project) => {
    if (!project.publication || !['published', 'completed'].includes(project.stage)) return [];
    return project.publication.groups.filter(({ members }) => members.some(({ id }) => officialAccountId(id) === studentId))
      .map((group) => ({ id: project.id + ':' + group.id, project, group }));
  });
}

export function studentProjectEvents(projects: SprintProject[], studentId: string) {
  return projectEvents(projects.filter(({ approvedIds }) => approvedIds.includes(studentId)))
    .filter(({ at }) => Number.isFinite(Date.parse(at)));
}

export function studentProjectGrade(project: SprintProject, studentId: string): number | undefined {
  if (project.stage !== 'completed' || !project.approvedIds.includes(studentId)
    || !project.proposal.some((group) => group.includes(studentId))) return undefined;
  return project.evaluation?.grades[studentId];
}
