import type { Weights } from './model.ts';
import { validateWeights, makeWeights } from './model.ts';

// Presentation contracts only. IDs are opaque; these are not HTTP endpoint definitions.
export type ProjectStage = 'draft' | 'active' | 'review' | 'published' | 'completed';
export type RegistrationStage = 'unpublished' | 'open' | 'closed';
export type JoinRequest = { id: string; studentId: string; studentName: string; projectId: string; requestedAt: string; status: 'pending' | 'accepted' | 'rejected' };
export type ProjectEvaluation = { mode: 'group' | 'individual'; grades: Record<string, number> };
export type SprintProject = {
  teacherId?: string; id: string; name: string; description: string; unitId: string; capacity: number; groupSize: number;
  registrationDeadline: string; deliveryAt: string; presentationAt: string; location: string;
  weights: Weights; stage: ProjectStage; registration: RegistrationStage; approvedIds: string[];
  proposal: string[][]; evaluation?: ProjectEvaluation;
};
export type AgendaEvent = { projectId: string; projectName: string; unitId: string; at: string; kind: 'delivery' | 'presentation'; location?: string };
export const projectStageLabels: Record<ProjectStage, string> = { draft: 'Rascunho', active: 'Projeto ativo', review: 'Grupos em revisão', published: 'Grupos publicados', completed: 'Concluído' };
export const registrationLabels: Record<RegistrationStage, string> = { unpublished: 'Por abrir', open: 'Inscrições abertas', closed: 'Inscrições encerradas' };

export function validateSprintProject(project: SprintProject, unitIds: string[], now = Date.now()) {
  if (!project.name.trim() || project.name.trim().length > 120 || !project.description.trim()) throw new Error('Preenche o nome (até 120 caracteres) e a descrição.');
  if (!unitIds.includes(project.unitId)) throw new Error('Escolhe uma cadeira associada ao professor.');
  if (!Number.isInteger(project.capacity) || project.capacity < 2 || project.capacity > 1000) throw new Error('O máximo de participantes deve ser um inteiro entre 2 e 1000.');
  if (!Number.isInteger(project.groupSize) || project.groupSize < 2 || project.groupSize > project.capacity || project.groupSize > 50) throw new Error('O máximo por grupo deve ser entre 2 e 50 e não exceder a capacidade.');
  const [registration, delivery, presentation] = [project.registrationDeadline, project.deliveryAt, project.presentationAt].map((at) => Date.parse(at));
  if (![registration, delivery, presentation].every(Number.isFinite)) throw new Error('Escolhe a data e hora de inscrição, entrega e apresentação.');
  if (registration <= now) throw new Error('A data-limite de inscrição deve ser futura.');
  if (registration >= delivery || registration >= presentation) throw new Error('As inscrições devem terminar antes da entrega e da apresentação.');
  if (presentation < delivery) throw new Error('A apresentação não pode ocorrer antes da entrega.');
  validateWeights(project.weights);
}

export function reviewRequest(project: SprintProject, request: JoinRequest, decision: 'accepted' | 'rejected', now = Date.now()): SprintProject {
  if (request.projectId !== project.id || request.status !== 'pending') throw new Error('Este pedido já foi tratado ou não pertence ao projeto.');
  if (project.registration !== 'open' || Date.parse(project.registrationDeadline) <= now) throw new Error('As inscrições estão encerradas.');
  if (decision === 'rejected') return project;
  if (project.approvedIds.includes(request.studentId)) throw new Error('Este aluno já está aprovado.');
  if (project.approvedIds.length >= project.capacity) throw new Error('O projeto já atingiu a lotação.');
  const approvedIds = [...project.approvedIds, request.studentId];
  return { ...project, approvedIds, registration: approvedIds.length === project.capacity ? 'closed' : 'open' };
}

export function validateProposal(project: SprintProject, proposal: string[][]) {
  const members = proposal.flat();
  if (project.registration !== 'closed' || project.approvedIds.length < 2) throw new Error('Encerra as inscrições com pelo menos dois participantes aprovados.');
  if (!proposal.length || proposal.some((group) => !group.length || group.length > project.groupSize) || members.length !== project.approvedIds.length || new Set(members).size !== members.length || members.some((id) => !project.approvedIds.includes(id))) throw new Error('Esta proposta demonstrativa não corresponde aos participantes e tamanho atuais. A simulação real depende do backend.');
}

export function validateEvaluation(project: SprintProject, grades: Record<string, number>) {
  if (project.stage !== 'completed') throw new Error('A avaliação está disponível depois de concluir o projeto.');
  const members = project.proposal.flat();
  if (!members.length || Object.keys(grades).length !== members.length || members.some((id) => typeof grades[id] !== 'number' || !Number.isFinite(grades[id]) || grades[id] < 0 || grades[id] > 20)) throw new Error('Preenche uma nota entre 0 e 20 para todos os membros.');
}

export function agendaGroups(events: AgendaEvent[], allowedUnitIds: string[]) {
  const groups = new Map<string, { key: string; date: string; projectId: string; projectName: string; unitId: string; events: AgendaEvent[] }>();
  for (const event of events) {
    if (!allowedUnitIds.includes(event.unitId) || !Number.isFinite(Date.parse(event.at))) continue;
    const time = new Date(event.at);
    const date = `${time.getFullYear()}-${String(time.getMonth() + 1).padStart(2, '0')}-${String(time.getDate()).padStart(2, '0')}`;
    const key = `${event.projectId}:${date}`;
    const group = groups.get(key) ?? { key, date, projectId: event.projectId, projectName: event.projectName, unitId: event.unitId, events: [] };
    group.events.push(event); groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || a.projectName.localeCompare(b.projectName)).map((group) => ({ ...group, events: group.events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) }));
}

export function projectEvents(projects: SprintProject[]): AgendaEvent[] {
  return projects.filter((project) => project.stage !== 'draft').flatMap((project) => [
    { projectId: project.id, projectName: project.name, unitId: project.unitId, at: project.deliveryAt, kind: 'delivery' as const },
    { projectId: project.id, projectName: project.name, unitId: project.unitId, at: project.presentationAt, kind: 'presentation' as const, location: project.location },
  ]);
}

export function createSprintPreview() {
  const date = (days: number, hour: number) => { const at = new Date(); at.setDate(at.getDate() + days); at.setHours(hour, 0, 0, 0); return at.toISOString(); };
  const project: SprintProject = { teacherId: 'demo-teacher', id: 'sprint-demo', name: 'Sistema de Gestão de Biblioteca', description: 'Conceber uma biblioteca digital com pesquisa, empréstimos e uma experiência acessível.', unitId: 'demo-bd', capacity: 24, groupSize: 4, registrationDeadline: date(6, 18), deliveryAt: date(10, 14), presentationAt: date(10, 16), location: 'Sala B.12 · exemplo', weights: makeWeights([30, 0, 50, 0, 20, 0]), stage: 'active', registration: 'open', approvedIds: Array.from({ length: 8 }, (_, index) => `student-${index + 1}`), proposal: [] };
  const requests: JoinRequest[] = [9, 10, 11].map((index) => ({ id: `request-${index}`, studentId: `student-${index}`, studentName: ['Leonor Santos', 'Miguel Alves', 'Rita Gomes'][index - 9], projectId: project.id, requestedAt: date(-1, 10), status: 'pending' }));
  return { projects: [project], requests };
}

// Authored fixture, not a matching function. Deliberately unavailable for other configurations.
export const demoProposal = [['student-1', 'student-3', 'student-5', 'student-7'], ['student-2', 'student-4', 'student-6', 'student-8']];
