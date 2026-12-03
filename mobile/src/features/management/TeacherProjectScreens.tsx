import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppBadge } from '@/components/AppBadge';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { DateTimeField } from '@/components/DateTimeField';
import { EmptyState } from '@/components/EmptyState';
import { ProgressBar } from '@/components/ProgressBar';
import { SegmentedControl } from '@/components/SegmentedControl';
import { deriveSpecialty, specialtyLabels } from '@/features/student/specialty';
import { useTheme } from '@/theme/ThemeProvider';
import { useCurrentTime } from '@/hooks/useCurrentTime';
import { useManagement } from './ManagementProvider';
import { Avatar, Feedback, ManagementPage, Metric, newId, Section, ui, useFeedback, WeightEditor } from './ManagementUI';
import { makeWeights } from './model';
import { useTeacherProjects, useTeacherUnits } from './teacherCatalog';
import { agendaGroups, demoProposal, projectEvents, projectStageLabels, registrationLabels, reviewRequest, validateEvaluation, validateProposal, validateSprintProject, type SprintProject } from './sprintModel';

const formatAt = (value: string) => new Date(value).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short' });
const effectiveRegistration = (project: SprintProject, now: number) => project.registration === 'open' && Date.parse(project.registrationDeadline) <= now ? 'closed' : project.registration;
function PreviewNotice() {
  return <Feedback message={__DEV__ ? 'Demonstração · dados fictícios apenas nesta sessão. As ações não criam contas, projetos, inscrições, grupos ou notas oficiais.' : 'Esta área aguarda integração com o backend.'} />;
}
function ProjectCard({ project, link = true }: { project: SprintProject; link?: boolean }) {
  const now = useCurrentTime();
  const router = useRouter();
  const units = useTeacherUnits();
  const { requests } = useTeacherProjects();
  return <AppCard style={ui.stack}>
    <AppText variant="caption" tone="accent">{units.find(({ id }) => id === project.unitId)?.name}</AppText>
    <AppText variant="heading">{project.name}</AppText>
    <View style={ui.wrap}><AppBadge label={projectStageLabels[project.stage]} status={project.stage === 'published' || project.stage === 'completed' ? 'success' : 'info'} /><AppBadge label={registrationLabels[effectiveRegistration(project, now)]} /></View>
    <AppText variant="label">{project.approvedIds.length}/{project.capacity} participantes</AppText><ProgressBar value={project.approvedIds.length / project.capacity * 100} />
    <AppText variant="caption" tone="secondary">{requests.filter((request) => request.projectId === project.id && request.status === 'pending').length} pedidos pendentes · Máx. {project.groupSize} por grupo</AppText>
    {link && <AppButton title="Abrir projeto" variant="secondary" size="sm" onPress={() => router.push({ pathname: '/teacher/project/[id]', params: { id: project.id } })} />}
  </AppCard>;
}
function AgendaCards({ limit, unitId = 'all', date = '' }: { limit?: number; unitId?: string; date?: string }) {
  const now = useCurrentTime();
  const { projects } = useTeacherProjects();
  const units = useTeacherUnits();
  const groups = agendaGroups(projectEvents(projects), units.filter((unit) => unitId === 'all' || unit.id === unitId).map(({ id }) => id))
    .filter((group) => date ? group.date === date : group.events.some((event) => Date.parse(event.at) >= now));
  return <>{groups.length ? groups.slice(0, limit).map((group) => <AppCard key={group.key} style={ui.stackSmall}>
    <AppText variant="caption" tone="accent">{new Date(`${group.date}T12:00:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()}</AppText>
    <AppText variant="label">{group.projectName}</AppText><AppText variant="caption" tone="secondary">{units.find(({ id }) => id === group.unitId)?.name}</AppText>
    {group.events.map((event) => <AppText key={event.kind} variant="caption">{event.kind === 'delivery' ? 'Entrega' : 'Apresentação'} — {new Date(event.at).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}{event.location ? ` · ${event.location}` : ''}</AppText>)}
  </AppCard>) : <EmptyState title="Sem acontecimentos" description="Não há entregas ou apresentações para esta seleção." />}</>;
}

export function TeacherHome() {
  const { projects, requests } = useTeacherProjects();
  const units = useTeacherUnits();
  const { data } = useManagement();
  const router = useRouter();
  return <ManagementPage title="Olá, Professor" subtitle="Projetos, equipas e próximos passos."><PreviewNotice />
    <View style={ui.wrap}><Metric value={__DEV__ ? data.users.filter((user) => user.role === 'aluno' && user.unitIds.some((id) => units.some((unit) => unit.id === id))).length : null} label="Alunos associados · demo" /><Metric value={__DEV__ ? projects.filter((project) => project.stage !== 'completed' && project.stage !== 'draft').length : null} label="Projetos ativos" /><Metric value={__DEV__ ? requests.filter((request) => request.status === 'pending' && projects.some(({ id }) => id === request.projectId)).length : null} label="Pedidos pendentes" /></View>
    <AppCard style={ui.stack}><AppBadge label="AÇÕES RÁPIDAS" status="info" /><AppText variant="heading">Dá espaço a novas equipas.</AppText><AppButton title="Criar projeto" disabled={!__DEV__} onPress={() => router.push('/teacher/project/new')} /><AppButton title="Consultar pedidos" variant="secondary" onPress={() => router.push('/teacher/requests')} /><AppButton title="Consultar alunos" variant="outline" size="sm" onPress={() => router.push('/teacher/students')} /></AppCard>
    <Section title="Próximas entregas e apresentações"><AgendaCards limit={3} /><AppButton title="Ver agenda" variant="outline" onPress={() => router.push('/teacher/agenda')} /></Section>
  </ManagementPage>;
}
export function TeacherProjects() {
  const now = useCurrentTime();
  const { projects } = useTeacherProjects();
  const router = useRouter();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const list = projects.filter((project) => (filter === 'all' || (filter === 'open' || filter === 'closed' ? effectiveRegistration(project, now) === filter : project.stage === filter)) && project.name.toLocaleLowerCase('pt').includes(query.trim().toLocaleLowerCase('pt')));
  return <ManagementPage title="Projetos" subtitle="Das inscrições à avaliação final."><PreviewNotice /><AppButton title="Criar projeto" disabled={!__DEV__} onPress={() => router.push('/teacher/project/new')} /><AppInput label="Pesquisar projetos" value={query} onChangeText={setQuery} placeholder="Nome do projeto" />
    <AppSelect label="Filtrar por estado" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Todos' }, { value: 'draft', label: 'Rascunhos' }, { value: 'open', label: 'Inscrições abertas' }, { value: 'closed', label: 'Inscrições encerradas' }, { value: 'review', label: 'Grupos em revisão' }, { value: 'published', label: 'Grupos publicados' }, { value: 'completed', label: 'Concluídos' }]} />
    {list.length ? list.map((project) => <ProjectCard key={project.id} project={project} />) : <EmptyState title="Sem projetos nesta lista" description="Escolhe outro filtro ou cria um projeto demonstrativo." />}
  </ManagementPage>;
}
export function CreateProject() {
  const { editId } = useLocalSearchParams<{ editId?: string }>();
  const { projects } = useTeacherProjects();
  const initial = projects.find(({ id }) => id === editId);
  return <ManagementPage title={editId ? 'Editar projeto' : 'Novo projeto'} subtitle="Contexto, datas e competências prioritárias." backTo="/teacher/projects"><PreviewNotice />{__DEV__ && (!editId || initial?.stage === 'draft') ? <ProjectForm key={editId ?? 'new'} initial={initial} /> : <EmptyState title="Edição indisponível" description="Só os rascunhos demonstrativos podem ser editados. A edição real depende da API." />}</ManagementPage>;
}
function ProjectForm({ initial }: { initial?: SprintProject }) {
  const { session: owner } = useManagement();
  const { update } = useTeacherProjects();
  const units = useTeacherUnits();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<SprintProject>(() => initial ?? { id: newId('preview-project'), name: '', description: '', unitId: '', capacity: 24, groupSize: 4, registrationDeadline: '', deliveryAt: '', presentationAt: '', location: '', weights: makeWeights([0, 0, 0, 0, 0, 0]), stage: 'draft', registration: 'unpublished', approvedIds: [], proposal: [] });
  const [capacity, setCapacity] = useState(String(form.capacity));
  const [size, setSize] = useState(String(form.groupSize));
  const { error, run } = useFeedback();
  const patch = (change: Partial<SprintProject>) => setForm((current) => ({ ...current, ...change }));
  function save() {
    if (run(() => { const project = { ...form, teacherId: owner?.id, name: form.name.trim(), description: form.description.trim(), capacity: Number(capacity), groupSize: Number(size) }; validateSprintProject(project, units.map(({ id }) => id)); update((state) => ({ ...state, projects: [...state.projects.filter(({ id }) => id !== project.id), project] })); })) router.replace({ pathname: '/teacher/project/[id]', params: { id: form.id } });
  }
  return <><AppText variant="caption" tone="accent">{step + 1} DE 2 · {step ? 'COMPETÊNCIAS E REVISÃO' : 'DADOS E DATAS'}</AppText><ProgressBar value={step ? 100 : 50} />
    {!step ? <><Section title="Dados gerais"><AppInput label="Nome do projeto" value={form.name} onChangeText={(name) => patch({ name })} maxLength={120} /><AppSelect label="Cadeira" value={form.unitId} options={units.map((unit) => ({ value: unit.id, label: unit.name }))} onChange={(unitId) => patch({ unitId })} /><AppInput label="Descrição" value={form.description} onChangeText={(description) => patch({ description })} multiline maxLength={2000} style={{ minHeight: 96, textAlignVertical: 'top' }} /><AppInput label="Máximo de participantes" value={capacity} onChangeText={(text) => { if (/^\d*$/.test(text)) setCapacity(text); }} keyboardType="number-pad" maxLength={4} /><AppInput label="Máximo de alunos por grupo" value={size} onChangeText={(text) => { if (/^\d*$/.test(text)) setSize(text); }} keyboardType="number-pad" maxLength={3} /></Section>
      <Section title="Datas e apresentação" description="Cada acontecimento tem data e hora próprias."><DateTimeField label="Data-limite de inscrição" value={form.registrationDeadline} onChange={(registrationDeadline) => patch({ registrationDeadline })} /><DateTimeField label="Data de entrega do trabalho" value={form.deliveryAt} onChange={(deliveryAt) => patch({ deliveryAt })} /><DateTimeField label="Data de apresentação" value={form.presentationAt} onChange={(presentationAt) => patch({ presentationAt })} /><AppInput label="Sala/local (opcional)" value={form.location} maxLength={120} onChangeText={(location) => patch({ location })} /></Section><AppButton title="Continuar" onPress={() => setStep(1)} /></> : <>
      <Section title="Competências prioritárias" description="Importância de cada competência neste projeto. O total deve ser 100%; estes pesos são independentes dos pesos académicos da cadeira."><AppCard><WeightEditor value={form.weights} onChange={(weights) => patch({ weights })} /></AppCard></Section>
      <AppCard style={ui.stackSmall}><AppText variant="heading">Rever projeto</AppText><AppText>{form.name || 'Nome por preencher'}</AppText><AppText tone="secondary">{units.find(({ id }) => id === form.unitId)?.name ?? 'Cadeira por escolher'}</AppText><AppText>{capacity || '—'} lugares · máximo {size || '—'} por grupo</AppText><AppText variant="caption">Inscrições: {form.registrationDeadline ? formatAt(form.registrationDeadline) : 'Por definir'}</AppText><AppText variant="caption">Entrega: {form.deliveryAt ? formatAt(form.deliveryAt) : 'Por definir'}</AppText><AppText variant="caption">Apresentação: {form.presentationAt ? formatAt(form.presentationAt) : 'Por definir'}</AppText><AppText variant="caption">{form.location || 'Sem local indicado'}</AppText></AppCard>
      <Feedback message="Guardar cria apenas um rascunho nesta sessão. Não inscreve alunos nem forma grupos." /><Feedback message={error} /><AppButton title="Guardar rascunho demonstrativo" onPress={save} /><AppButton title="Voltar aos dados" variant="outline" onPress={() => setStep(0)} /></>}
  </>;
}

export function TeacherRequests() {
  const { projects, requests, update } = useTeacherProjects();
  const [filter, setFilter] = useState<'pending' | 'accepted' | 'rejected'>('pending');
  const [confirm, setConfirm] = useState<{ id: string; decision: 'accepted' | 'rejected' } | null>(null);
  const { error, run } = useFeedback();
  const router = useRouter();
  const list = requests.filter((request) => request.status === filter && projects.some(({ id }) => id === request.projectId));
  function decide() { if (!confirm) return; if (run(() => update((state) => {
    const request = state.requests.find(({ id }) => id === confirm.id);
    const project = state.projects.find(({ id }) => id === request?.projectId);
    if (!request || !project) throw new Error('Pedido indisponível.');
    const next = reviewRequest(project, request, confirm.decision);
    return { ...state, projects: state.projects.map((item) => item.id === next.id ? next : item), requests: state.requests.map((item) => item.id === request.id ? { ...item, status: confirm.decision } : item) };
  }))) setConfirm(null); }
  return <ManagementPage title="Pedidos" subtitle="Aceitar aprova a inscrição. O aluno continua sem grupo."><PreviewNotice /><SegmentedControl label="Estado dos pedidos" value={filter} onChange={setFilter} options={[{ value: 'pending', label: 'Pendentes' }, { value: 'accepted', label: 'Aceites' }, { value: 'rejected', label: 'Rejeitados' }]} /><Feedback message={error} />
    {confirm && <AppCard style={ui.stack}><AppText variant="heading">{confirm.decision === 'accepted' ? 'Aceitar' : 'Rejeitar'} este pedido?</AppText><AppText>{requests.find(({ id }) => id === confirm.id)?.studentName}</AppText><AppText variant="caption" tone="secondary">{confirm.decision === 'accepted' ? 'Ocupa uma vaga neste preview. Não cria um grupo.' : 'O aluno não será inscrito neste preview.'}</AppText><AppButton title="Confirmar na demonstração" onPress={decide} /><AppButton title="Cancelar" variant="outline" onPress={() => setConfirm(null)} /></AppCard>}
    {list.length ? list.map((request) => <AppCard key={request.id} style={ui.stack}><View style={ui.row}><Avatar name={request.studentName} /><AppText variant="heading" style={ui.flex}>{request.studentName}</AppText></View><AppText>{projects.find(({ id }) => id === request.projectId)?.name}</AppText><AppText variant="caption" tone="secondary">{formatAt(request.requestedAt)}</AppText><AppBadge label={{ pending: 'Pendente', accepted: 'Inscrição aprovada', rejected: 'Rejeitado' }[request.status]} status={request.status === 'accepted' ? 'success' : 'neutral'} /><AppButton title="Ver perfil de competências" size="sm" variant="secondary" onPress={() => router.push({ pathname: '/teacher/student/[id]', params: { id: request.studentId } })} />{request.status === 'pending' && <><AppButton title="Aceitar" onPress={() => setConfirm({ id: request.id, decision: 'accepted' })} /><AppButton title="Rejeitar" variant="outline" onPress={() => setConfirm({ id: request.id, decision: 'rejected' })} /></>}</AppCard>) : <EmptyState title="Sem pedidos neste estado" description="Os pedidos dos teus projetos aparecem aqui." />}
  </ManagementPage>;
}

export function TeacherProjectDetail() {
  const now = useCurrentTime();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects, update } = useTeacherProjects();
  const unitIds = useTeacherUnits().map(({ id }) => id);
  const project = projects.find((item) => item.id === id);
  const [confirmation, setConfirmation] = useState<'open' | 'close' | 'publish' | 'complete' | null>(null);
  const { error, run } = useFeedback();
  const router = useRouter();
  function change(action: (project: SprintProject) => SprintProject) { return run(() => update((state) => ({ ...state, projects: state.projects.map((item) => item.id === id ? action(item) : item) }))); }
  function confirm() { if (change((current) => {
    if (confirmation === 'open') { validateSprintProject(current, unitIds); return { ...current, stage: 'active', registration: 'open' }; }
    if (confirmation === 'close') return { ...current, registration: 'closed' };
    if (confirmation === 'publish') { validateProposal(current, current.proposal); return { ...current, stage: 'published' }; }
    if (confirmation === 'complete') return { ...current, stage: 'completed' };
    return current;
  })) setConfirmation(null); }
  function simulate() { change((current) => { const next = { ...current, registration: 'closed' as const }; validateProposal(next, demoProposal); if (current.id !== 'sprint-demo') throw new Error('A simulação deste projeto aguarda resposta do backend. A proposta de exemplo só pertence ao projeto demonstrativo.'); return { ...next, proposal: demoProposal.map((group) => [...group]), stage: 'review' }; }); }
  return <ManagementPage title={project?.name ?? 'Projeto indisponível'} backTo="/teacher/projects"><PreviewNotice />{!project ? <EmptyState title="Projeto não encontrado" description="Volta à lista para escolher um projeto." /> : <>
    <ProjectCard project={project} link={false} /><AppText tone="secondary">{project.description}</AppText><AppCard style={ui.stackSmall}><AppText variant="label">Datas do projeto</AppText><AppText variant="caption">Inscrições até {formatAt(project.registrationDeadline)}</AppText><AppText variant="caption">Entrega · {formatAt(project.deliveryAt)}</AppText><AppText variant="caption">Apresentação · {formatAt(project.presentationAt)}</AppText><AppText variant="caption" tone="secondary">{project.location || 'Sem local indicado'}</AppText></AppCard><Feedback message={error} />
    {confirmation && <AppCard style={ui.stack}><AppText variant="heading">{({ open: 'Abrir inscrições?', close: 'Encerrar inscrições?', publish: 'Publicar grupos?', complete: 'Concluir projeto?' })[confirmation]}</AppText><AppText tone="secondary">{confirmation === 'close' ? `Podes avançar com ${project.approvedIds.length}/${project.capacity} participantes, sem preencher todas as vagas. Os pedidos pendentes ficam por resolver.` : confirmation === 'publish' ? 'A proposta passa a definitiva apenas neste preview. Não é enviada aos alunos reais.' : 'Esta ação afeta apenas a demonstração desta sessão.'}</AppText><AppButton title="Confirmar na demonstração" onPress={confirm} /><AppButton title="Cancelar" variant="outline" onPress={() => setConfirmation(null)} /></AppCard>}
    {project.stage === 'draft' && <><AppButton title="Editar rascunho" variant="outline" onPress={() => router.push({ pathname: '/teacher/project/new', params: { editId: project.id } })} /><AppButton title="Abrir inscrições · demo" onPress={() => setConfirmation('open')} /></>}
    {project.stage === 'active' && effectiveRegistration(project, now) === 'open' && <AppButton title="Encerrar inscrições" variant="outline" onPress={() => setConfirmation('close')} />}
    {project.stage === 'active' && effectiveRegistration(project, now) === 'closed' && <><AppText variant="caption" tone="secondary">Simulação separada da publicação. Pelo menos dois participantes aprovados; não é necessário atingir a lotação.</AppText><AppButton title="Consultar simulação demonstrativa" disabled={project.approvedIds.length < 2} onPress={simulate} /></>}
    {(project.stage === 'review' || project.stage === 'published' || project.stage === 'completed') && <Section title={project.stage === 'review' ? 'Proposta de grupos · demonstração' : 'Grupos definitivos · demonstração'} description="Proposta escrita para este exemplo. A simulação real depende do backend."><GroupCards project={project} />{project.stage === 'review' && <><AppButton title="Publicar grupos · demo" onPress={() => setConfirmation('publish')} /><AppButton title="Solicitar nova simulação · aguarda API" variant="outline" disabled /><AppButton title="Ajustar grupos · aguarda API" variant="outline" disabled /></>}</Section>}
    {project.stage === 'published' && <AppButton title="Concluir projeto · demo" onPress={() => setConfirmation('complete')} />}
    {project.stage === 'completed' && <><Feedback success message={project.evaluation ? 'Avaliação guardada apenas nesta sessão demonstrativa.' : 'Projeto concluído. A avaliação pode ser preparada.'} /><AppButton title="Avaliar projeto" onPress={() => router.push({ pathname: '/teacher/project/evaluate', params: { id: project.id } })} /></>}
    <Section title="Competências prioritárias"><AppCard><WeightEditor value={project.weights} /></AppCard></Section>
  </>}</ManagementPage>;
}

function MemberSpecialty({ id }: { id: string }) {
  const { data } = useManagement();
  const member = data.users.find((user) => user.id === id);
  const { primary, secondary, tied } = deriveSpecialty(member?.scores);
  return <View style={ui.row}><Avatar name={member?.name ?? 'Aluno'} /><View style={ui.flex}><AppText variant="label">{member?.name ?? 'Aluno indisponível'}</AppText><AppText variant="caption" tone="accent">{primary ? specialtyLabels[primary.key] : 'Sem especialidade'}</AppText><AppText variant="caption" tone="secondary">Complementar · {secondary ? specialtyLabels[secondary.key] : 'Sem dados'}{tied ? ' · há empate no perfil' : ''}</AppText></View></View>;
}
function GroupCards({ project }: { project: SprintProject }) {
  const { data } = useManagement();
  return <>{project.proposal.map((group, index) => <AppCard key={index} style={ui.stack}><View style={ui.spread}><AppText variant="heading">Grupo {index + 1}</AppText><AppBadge label={`${group.length} alunos`} /></View>{group.map((id) => <MemberSpecialty key={id} id={id} />)}<AppText variant="caption" tone="secondary">Competências do grupo · média dos perfis fictícios</AppText>{data.competencies.map(({ key, title }) => { const values = group.map((id) => data.users.find((user) => user.id === id)?.scores?.[key]).filter((value): value is number => typeof value === 'number'); return <ProgressBar key={key} label={`${title}${values.length !== group.length ? ' · dados parciais' : ''}`} value={values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0} />; })}<AppText variant="caption" tone="secondary">Indicador de equilíbrio indisponível; depende da simulação do backend.</AppText></AppCard>)}</>;
}
export function TeacherAgenda() {
  const units = useTeacherUnits();
  const [unitId, setUnitId] = useState('all');
  const [date, setDate] = useState('');
  const selected = date ? new Date(date) : null;
  const day = selected ? `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, '0')}-${String(selected.getDate()).padStart(2, '0')}` : '';
  return <ManagementPage title="Agenda" subtitle="Entregas e apresentações das tuas cadeiras." backTo="/teacher"><PreviewNotice /><AppSelect label="Filtrar por cadeira" value={unitId} onChange={setUnitId} options={[{ value: 'all', label: 'Todas as minhas cadeiras' }, ...units.map((unit) => ({ value: unit.id, label: unit.name }))]} /><DateTimeField label="Consultar um dia (opcional)" value={date} onChange={setDate} />{date && <AppButton title="Ver próximos acontecimentos" variant="outline" onPress={() => setDate('')} />}<AgendaCards unitId={unitId} date={day} /></ManagementPage>;
}

export function TeacherEvaluation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects } = useTeacherProjects();
  const project = projects.find((item) => item.id === id);
  return <ManagementPage title="Avaliar projeto" backTo={project ? { pathname: '/teacher/project/[id]', params: { id: project.id } } : '/teacher/projects'}><PreviewNotice />{project?.stage === 'completed' ? <EvaluationForm project={project} /> : <EmptyState title="Avaliação indisponível" description="Conclui o projeto depois de publicar os grupos para preparar a avaliação." />}</ManagementPage>;
}
function EvaluationForm({ project }: { project: SprintProject }) {
  const { update } = useTeacherProjects();
  const { data } = useManagement();
  const [mode, setMode] = useState<'group' | 'individual'>(project.evaluation?.mode ?? 'group');
  const [values, setValues] = useState<Record<string, string>>({});
  const [review, setReview] = useState<Record<string, number> | null>(null);
  const [saved, setSaved] = useState(false);
  const { error, run } = useFeedback();
  const memberName = (id: string) => data.users.find((user) => user.id === id)?.name ?? id;
  function edit(key: string, text: string) { setValues({ ...values, [key]: text }); setReview(null); setSaved(false); }
  function grades() { const result: Record<string, number> = {}; project.proposal.forEach((group, index) => group.forEach((id) => { const text = values[mode === 'group' ? `group-${index}` : id]?.trim(); result[id] = text && /^\d{1,2}([.,]\d{1,2})?$/.test(text) ? Number(text.replace(',', '.')) : NaN; })); validateEvaluation(project, result); return result; }
  function save() { if (!review) return; run(() => { validateEvaluation(project, review); update((state) => ({ ...state, projects: state.projects.map((item) => item.id === project.id ? { ...item, evaluation: { mode, grades: review } } : item) })); setSaved(true); setReview(null); }); }
  return <><AppText variant="heading">{project.name}</AppText><Feedback message="A nota deste projeto não é a nota final da cadeira. O histórico académico não será alterado." /><SegmentedControl label="Tipo de avaliação" value={mode} onChange={(next) => { setMode(next); setValues({}); setReview(null); setSaved(false); }} options={[{ label: 'Nota de grupo', value: 'group' }, { label: 'Nota individual', value: 'individual' }]} />
    {project.proposal.map((group, index) => <AppCard key={index} style={ui.stack}><AppText variant="heading">Grupo {index + 1}</AppText>{mode === 'group' ? <><AppText variant="caption" tone="secondary">{group.map(memberName).join(' · ')}</AppText><AppInput label="Nota para todos os membros (0–20)" keyboardType="decimal-pad" value={values[`group-${index}`] ?? ''} maxLength={5} onChangeText={(text) => edit(`group-${index}`, text)} /></> : group.map((id) => <AppInput key={id} label={`${memberName(id)} (0–20)`} keyboardType="decimal-pad" maxLength={5} value={values[id] ?? ''} onChangeText={(text) => edit(id, text)} />)}</AppCard>)}
    <Feedback message={error} /><AppButton title="Rever avaliação" onPress={() => run(() => setReview(grades()))} />{review && <AppCard style={ui.stack}><AppText variant="heading">Confirmar avaliação?</AppText>{Object.entries(review).map(([id, grade]) => <AppText key={id} variant="caption">{memberName(id)} — {grade} valores</AppText>)}<AppButton title="Confirmar notas na demonstração" onPress={save} /><AppButton title="Continuar a editar" variant="outline" onPress={() => setReview(null)} /></AppCard>}{saved && <Feedback success message="Avaliação guardada nesta sessão demonstrativa. Nenhuma nota foi enviada ao backend." />}
  </>;
}
export function TeacherProfile() {
  const { session, endSession } = useManagement();
  const { reset } = useTeacherProjects();
  const { preference, setPreference } = useTheme();
  const units = useTeacherUnits();
  return <ManagementPage title="Perfil" subtitle="Dados e preferências do professor."><PreviewNotice /><AppCard style={ui.stack}><Avatar name={session?.name ?? 'Professor'} /><AppText variant="heading">{session?.name}</AppText><AppText selectable>{session?.email}</AppText><AppText tone="secondary">{session?.teacherDetails?.department || 'Departamento não indicado'}</AppText></AppCard><Section title={`Cadeiras que leciona — ${units.length}`} description={session?.teacherDetails ? 'Seleção do registo demonstrativo. A associação oficial aguarda validação e integração.' : 'Associações fictícias do professor de demonstração.'}>{units.length ? units.map((unit) => <AppCard key={unit.id}><AppText>{unit.name}</AppText></AppCard>) : <EmptyState title="Sem cadeiras associadas" description="A associação oficial será disponibilizada pelo backend." />}</Section><Section title="Definições"><SegmentedControl label="Aparência" value={preference} onChange={setPreference} options={[{ label: 'Sistema', value: 'system' }, { label: 'Claro', value: 'light' }, { label: 'Escuro', value: 'dark' }]} />{__DEV__ && <AppButton title="Repor exemplos desta sessão" variant="outline" onPress={reset} />}</Section><AppButton title="Terminar sessão" variant="outline" onPress={endSession} /></ManagementPage>;
}
