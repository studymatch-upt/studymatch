import { useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, View, type ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionConfirmation } from '@/components/ActionConfirmation';
import { LoadingState } from '@/components/LoadingState';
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
import { OfficialProjectScreen } from './OfficialProjectScreen';
import { adminError } from '../admin/adminApi';
import { createOfficialProject } from './projectApi';
import { fatimaId } from './rolePreview';
import { restoreProjectGroups } from './demoIntegration';
import { makeWeights, validateWeights } from './model';
import { useTeacherProjects, useTeacherUnits } from './teacherCatalog';
import { agendaGroups, completeProject, effectiveRegistration, evaluationDraft, gradesFromDraft, projectEvents, projectStageLabels, registrationLabels, reviewRequest, syncPresentationDay, validateEvaluation, validateProjectDetails, validateProjectSchedule, validateSprintProject, type SprintProject } from './sprintModel';

const formatAt = (value: string) => new Date(value).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short' });
function ProjectCard({ project }: { project: SprintProject }) {
  const now = useCurrentTime();
  const router = useRouter();
  const units = useTeacherUnits();
  const { requests } = useTeacherProjects();
  const registration = effectiveRegistration(project, now);
  const pending = requests.filter((request) => request.projectId === project.id && request.status === 'pending').length;
  return <AppCard style={ui.stack}>
    <View style={ui.stackSmall}>
      <AppText variant="heading">{project.name}</AppText>
      <AppText variant="caption" tone="secondary">{units.find(({ id }) => id === project.unitId)?.name}</AppText>
    </View>
    <AppBadge label={project.stage === 'active' ? registrationLabels[registration] : projectStageLabels[project.stage]} />
    {!!project.deliveryAt && <AppText variant="caption">{registration === 'open' || project.stage === 'draft'
      ? `Inscrições até ${formatAt(project.registrationDeadline)}`
      : `Entrega · ${formatAt(project.deliveryAt)}`}</AppText>}
    <AppText variant="label">{project.approvedIds.length}/{project.capacity} participantes aprovados</AppText>
    {pending > 0 && <AppText variant="caption" tone="secondary">{pending} {pending === 1 ? 'pedido pendente' : 'pedidos pendentes'}</AppText>}
    <AppButton title="Abrir projeto" variant="secondary" size="sm" onPress={() => router.push({ pathname: '/teacher/project/[id]', params: { id: project.id } })} />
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

function OfficialProjectStatus() {
  const { session } = useManagement();
  const { projects, officialLoading, officialError, reloadOfficial } = useTeacherProjects();
  if (!session?.officialId && session?.id !== fatimaId) return null;
  if (officialLoading) return projects.length ? null : <LoadingState message="A carregar projetos do servidor…" />;
  const message = officialError || (session?.id === fatimaId && !projects.some((project) => project.templateId)
    ? 'O projeto da Fátima ainda não está disponível. Confirma que o servidor está a correr com o perfil demo.' : '');
  return message ? <><Feedback message={message} /><AppButton title="Atualizar projetos" size="sm" variant="outline" onPress={reloadOfficial} /></> : null;
}

export function TeacherHome() {
  const { projects, requests } = useTeacherProjects();
  const units = useTeacherUnits();
  const { session, data } = useManagement();
  const router = useRouter();
  const students = session?.id === fatimaId
    ? new Set(projects.flatMap(({ approvedIds }) => approvedIds)).size
    : data.users.filter((user) => user.role === 'aluno' && user.unitIds.some((id) => units.some((unit) => unit.id === id))).length;
  return <ManagementPage title={'Olá, ' + (session?.name.split(' ')[0] || 'Professor') + '!'} subtitle={session?.teacherDetails?.department || undefined}>
    <View style={ui.metricGrid}>
      <Metric value={units.length} label="Cadeiras" />
      <Metric value={students} label="Alunos" />
      <Metric value={projects.filter((project) => project.stage !== 'completed' && project.stage !== 'draft').length} label="Projetos ativos" />
      <Metric value={requests.filter((request) => request.status === 'pending' && projects.some(({ id }) => id === request.projectId)).length} label="Pedidos pendentes" />
    </View>
    <AppButton title="Criar projeto" onPress={() => router.push('/teacher/project/new')} />
    <Section title="Os teus projetos">
      <OfficialProjectStatus />
      {projects.length ? projects.slice(0, 3).map((project) => <ProjectCard key={project.id} project={project} />)
        : <EmptyState title="Sem projetos" description="Cria um projeto para abrir inscrições." />}
    </Section>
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
  return <ManagementPage title="Projetos"><AppButton title="Criar projeto" onPress={() => router.push('/teacher/project/new')} /><OfficialProjectStatus /><AppInput label="Pesquisar projetos" value={query} onChangeText={setQuery} placeholder="Nome do projeto" />
    <AppSelect label="Filtrar por estado" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Todos' }, { value: 'draft', label: 'Rascunhos' }, { value: 'open', label: 'Inscrições abertas' }, { value: 'closed', label: 'Inscrições encerradas' }, { value: 'review', label: 'Grupos em revisão' }, { value: 'published', label: 'Grupos publicados' }, { value: 'completed', label: 'Concluídos' }]} />
    {list.length ? list.map((project) => <ProjectCard key={project.id} project={project} />) : <EmptyState title="Sem projetos nesta lista" description="Escolhe outro filtro ou cria um projeto demonstrativo." />}
  </ManagementPage>;
}
export function CreateProject() {
  const { editId } = useLocalSearchParams<{ editId?: string }>();
  const { projects } = useTeacherProjects();
  const initial = projects.find(({ id }) => id === editId);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  return <ManagementPage scrollRef={scrollRef} title={editId ? 'Editar rascunho' : 'Novo rascunho'} subtitle="Modo de demonstração" backTo="/teacher/projects">{__DEV__ && (!editId || initial?.stage === 'draft') ? <ProjectForm key={editId ?? 'new'} initial={initial} scrollToTop={() => scrollRef.current?.scrollTo({ y: 0, animated: false })} /> : <EmptyState title="Edição indisponível" description="Só os rascunhos demonstrativos podem ser editados. A edição real depende da API." />}</ManagementPage>;
}
const projectSteps = ['Dados gerais', 'Prazos', 'Detalhes adicionais', 'Revisão antes de criar'];

function ProjectForm({ initial, scrollToTop }: { initial?: SprintProject; scrollToTop: () => void }) {
  const { session: owner } = useManagement();
  const { update } = useTeacherProjects();
  const units = useTeacherUnits();
  const unitIds = units.map(({ id }) => id);
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<SprintProject>(() => initial ?? {
    id: newId('preview-project'), name: '', description: '', unitId: '',
    capacity: 24, groupSize: 5, registrationDeadline: '', deliveryAt: '',
    presentationAt: '', location: '', weights: makeWeights([0, 0, 0, 0, 0, 0]),
    stage: 'draft', registration: 'unpublished', approvedIds: [], proposal: [],
  });
  const [capacity, setCapacity] = useState(String(form.capacity));
  const [groupSize, setGroupSize] = useState(String(form.groupSize));
  const [sameDay, setSameDay] = useState(() => !!initial?.deliveryAt && !!initial?.presentationAt
    && new Date(initial.deliveryAt).toDateString() === new Date(initial.presentationAt).toDateString());
  const { colors } = useTheme();
  const { error, run } = useFeedback();
  const patch = (change: Partial<SprintProject>) => setForm((current) => ({ ...current, ...change }));
  const project = {
    ...form, teacherId: owner?.id, name: form.name.trim(), description: form.description.trim(),
    location: form.location.trim(), capacity: Number(capacity), groupSize: Number(groupSize),
  };

  function next() {
    run(() => {
      if (step === 0) validateProjectDetails(project, unitIds);
      if (step === 1) validateProjectSchedule(project);
      if (step === 2) validateWeights(project.weights);
      goTo(step + 1);
    });
  }

  function goTo(nextStep: number) {
    Keyboard.dismiss();
    setStep(nextStep);
    scrollToTop();
  }

  function save() {
    if (!run(() => {
      validateSprintProject(project, unitIds);
      update((state) => ({
        ...state,
        projects: initial
          ? state.projects.map((item) => item.id === project.id ? project : item)
          : [...state.projects, project],
      }));
    })) return;
    router.replace({ pathname: '/teacher/project/[id]', params: { id: project.id } });
  }

  return <>
    <ProgressBar label={`Etapa ${step + 1} de ${projectSteps.length}`} value={(step + 1) / projectSteps.length * 100} />
    <Section title={projectSteps[step]}>
      {step === 0 && <>
        <AppInput label="Nome do projeto" value={form.name} onChangeText={(name) => patch({ name })} maxLength={120} />
        {units.length ? <AppSelect label="Cadeira" value={form.unitId} options={units.map((unit) => ({ value: unit.id, label: unit.name }))} onChange={(unitId) => patch({ unitId })} />
          : <Feedback message="Associa uma cadeira a este professor no Administrador para criar um projeto de exemplo." />}
        <AppInput label="Descrição" value={form.description} onChangeText={(description) => patch({ description })} multiline maxLength={2000} style={{ minHeight: 80, textAlignVertical: 'top' }} />
        <AppInput label="Limite de participantes" value={capacity} onChangeText={(text) => { if (/^\d*$/.test(text)) setCapacity(text); }} keyboardType="number-pad" maxLength={4} />
        <AppInput label="Tamanho pretendido dos grupos" value={groupSize} onChangeText={(text) => { if (/^\d*$/.test(text)) setGroupSize(text); }} keyboardType="number-pad" maxLength={2} />
      </>}
      {step === 1 && <>
        <DateTimeField label="Data-limite de inscrição" value={form.registrationDeadline} onChange={(registrationDeadline) => patch({ registrationDeadline })} />
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: sameDay }}
          style={{ minHeight: 48, justifyContent: 'center' }}
          onPress={() => {
            if (!sameDay) patch({ presentationAt: syncPresentationDay(form.deliveryAt, form.presentationAt) });
            setSameDay(!sameDay);
          }}>
          <AppText style={{ color: colors.accentText }}>{sameDay ? '☑' : '☐'}  Entrega e apresentação no mesmo dia</AppText>
        </Pressable>
        <DateTimeField label="Entrega do trabalho" value={form.deliveryAt} onChange={(deliveryAt) => patch({
          deliveryAt, presentationAt: sameDay ? syncPresentationDay(deliveryAt, form.presentationAt) : form.presentationAt,
        })} />
        {(!sameDay || form.deliveryAt) && <DateTimeField label="Apresentação" value={form.presentationAt}
          fixedDay={sameDay ? form.deliveryAt : undefined} onChange={(presentationAt) => patch({ presentationAt })} />}
      </>}
      {step === 2 && <>
        <AppInput label="Sala ou local (opcional)" value={form.location} maxLength={120} onChangeText={(location) => patch({ location })} />
        <AppCard><WeightEditor value={form.weights} onChange={(weights) => patch({ weights })} /></AppCard>
      </>}
      {step === 3 && <>
        <AppCard style={ui.stackSmall}>
          <AppText variant="heading">{project.name}</AppText>
          <AppText tone="secondary">{units.find(({ id }) => id === project.unitId)?.name}</AppText>
          <AppText>{project.description}</AppText>
          <AppText>{project.capacity} lugares · {project.groupSize} elementos por grupo (preferência)</AppText>
          <ProjectDates project={project} />
        </AppCard>
        <AppCard><WeightEditor value={project.weights} /></AppCard>
      </>}
    </Section>
    <Feedback message={error} />
    {step < 3
      ? <AppButton title={step === 2 ? 'Rever projeto' : 'Continuar'} disabled={step === 0 && !units.length} onPress={next} />
      : <AppButton title="Guardar rascunho" onPress={save} />}
    {step > 0 && <AppButton title="Etapa anterior" variant="outline" onPress={() => run(() => goTo(step - 1))} />}
  </>;
}

function ProjectDates({ project }: { project: SprintProject }) {
  return <View style={ui.stackSmall}>
    <AppText variant="caption">Inscrições até {formatAt(project.registrationDeadline)}</AppText>
    <AppText variant="caption">Entrega · {formatAt(project.deliveryAt)}</AppText>
    <AppText variant="caption">Apresentação · {formatAt(project.presentationAt)}</AppText>
    {project.location && <AppText variant="caption" tone="secondary">{project.location}</AppText>}
  </View>;
}

export function TeacherRequests() {
  const now = useCurrentTime();
  const { data } = useManagement();
  const units = useTeacherUnits();
  const { projects, requests, update } = useTeacherProjects();
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const [filter, setFilter] = useState<'pending' | 'accepted' | 'rejected'>('pending');
  const [confirm, setConfirm] = useState<{ id: string; decision: 'accepted' | 'rejected' } | null>(null);
  const { error, run, clearError } = useFeedback();
  const router = useRouter();
  const scope = projectId ? projects.filter(({ id }) => id === projectId) : projects;
  const list = requests.filter((request) => request.status === filter && scope.some(({ id }) => id === request.projectId));

  function decide() {
    if (!confirm) return;
    if (run(() => update((state) => {
      const request = state.requests.find(({ id }) => id === confirm.id);
      const project = state.projects.find(({ id }) => id === request?.projectId);
      if (!request || !project || !scope.some(({ id }) => id === project.id)) throw new Error('Pedido indisponível.');
      const next = reviewRequest(project, request, confirm.decision);
      return {
        ...state,
        projects: state.projects.map((item) => item.id === next.id ? next : item),
        requests: state.requests.map((item) => item.id === request.id ? { ...item, status: confirm.decision } : item),
      };
    }))) setConfirm(null);
  }

  return <ManagementPage title="Pedidos" subtitle={projectId ? scope[0]?.name ?? 'Projeto indisponível' : undefined}>
    <SegmentedControl label="Estado dos pedidos" value={filter} onChange={(value) => { setFilter(value); setConfirm(null); clearError(); }}
      options={[{ value: 'pending', label: 'Pendentes' }, { value: 'accepted', label: 'Aceites' }, { value: 'rejected', label: 'Rejeitados' }]} />
    {projectId && <AppButton title="Ver pedidos de todos os projetos" size="sm" variant="outline" onPress={() => router.setParams({ projectId: undefined })} />}
    {list.length ? list.map((request) => {
      const project = scope.find(({ id }) => id === request.projectId);
      if (!project) return null;
      const member = data.users.find(({ id }) => id === request.studentId);
      const registrationOpen = effectiveRegistration(project, now) === 'open';
      const hasPlaces = project.approvedIds.length < project.capacity;
      const selecting = confirm?.id === request.id;
      return <AppCard key={request.id} style={ui.stack}>
        <View style={ui.row}><Avatar name={request.studentName} /><AppText variant="heading" style={ui.flex}>{request.studentName}</AppText></View>
        <View style={ui.stackSmall}>
          <AppText variant="label">{project.name}</AppText>
          <AppText variant="caption" tone="secondary">{units.find(({ id }) => id === project.unitId)?.name} · {formatAt(request.requestedAt)}</AppText>
          <SpecialtySummary scores={member?.scores} />
        </View>
        <AppBadge label={{ pending: 'Pendente', accepted: 'Inscrição aprovada', rejected: 'Rejeitado' }[request.status]}
          status={request.status === 'accepted' ? 'success' : request.status === 'pending' ? 'warning' : 'neutral'} />
        {member && <AppButton title="Consultar perfil" size="sm" variant="secondary" onPress={() => router.push({ pathname: '/teacher/student/[id]', params: { id: request.studentId } })} />}
        {request.status === 'pending' && (selecting ? <>
          <AppText variant="label">{confirm.decision === 'accepted' ? 'Aceitar este pedido?' : 'Rejeitar este pedido?'}</AppText>
          <Feedback message={error} />
          <AppButton title="Confirmar" size="sm" onPress={decide} />
          <AppButton title="Cancelar" size="sm" variant="outline" onPress={() => { setConfirm(null); clearError(); }} />
        </> : registrationOpen ? <View style={ui.wrap}>
          <AppButton title="Aceitar" size="sm" disabled={!hasPlaces} onPress={() => { clearError(); setConfirm({ id: request.id, decision: 'accepted' }); }} />
          <AppButton title="Rejeitar" size="sm" variant="outline" onPress={() => { clearError(); setConfirm({ id: request.id, decision: 'rejected' }); }} />
        </View> : <AppText variant="caption" tone="secondary">{hasPlaces ? 'Inscrições encerradas' : 'Lotação atingida'}</AppText>)}
      </AppCard>;
    }) : <EmptyState title="Sem pedidos neste estado" description="Os pedidos dos teus projetos aparecem aqui." />}
  </ManagementPage>;
}

export function TeacherProjectDetail() {
  const now = useCurrentTime();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects, requests, update } = useTeacherProjects();
  const { session, data } = useManagement();
  const units = useTeacherUnits();
  const project = projects.find((item) => item.id === id);
  const router = useRouter();
  const { error, run } = useFeedback();
  const [confirmation, setConfirmation] = useState<'open' | 'close' | 'complete' | null>(null);
  const [linkError, setLinkError] = useState('');
  const [linking, setLinking] = useState(false);
  const [linkUnconfirmed, setLinkUnconfirmed] = useState(false);
  const linkPending = useRef(false);

  function change(action: (project: SprintProject) => SprintProject) {
    return run(() => update((state) => ({
      ...state,
      projects: state.projects.map((item) => item.id === id && item.teacherId === session?.id ? action(item) : item),
    })));
  }

  function confirm() {
    if (confirmation === 'close' && project?.templateId && !project.officialId && session?.officialId) {
      void linkRoster(project, session.officialId);
      return;
    }
    if (change((current) => {
      if (confirmation === 'open' && current.stage === 'draft') {
        validateSprintProject(current, units.map(({ id }) => id));
        return { ...current, stage: 'active', registration: 'open' };
      }
      if (confirmation === 'close' && current.stage === 'active') return { ...current, registration: 'closed' };
      if (confirmation === 'complete') return completeProject(current);
      throw new Error('Esta ação já não está disponível para o estado atual do projeto.');
    })) setConfirmation(null);
  }

  if (!project) return <ManagementPage title="Projeto indisponível" backTo="/teacher/projects">
    <EmptyState title="Projeto não encontrado" description="Volta à lista para escolher um projeto." />
  </ManagementPage>;

  const registration = effectiveRegistration(project, now);
  const pending = requests.filter((request) => request.projectId === project.id && request.status === 'pending').length;
  const unitName = units.find(({ id }) => id === project.unitId)?.name;
  const roster = project.approvedIds.map((id) => data.users.find((user) => user.id === id)?.officialId);
  const canLink = session?.officialId && roster.length >= 4
    && Math.ceil(roster.length / 5) * 4 <= roster.length && roster.every(Boolean);

  async function linkRoster(current: SprintProject, teacherId: string) {
    if (!canLink || linkPending.current || current.officialId || (!current.templateId && registration !== 'closed')) return;
    linkPending.current = true;
    setLinking(true);
    setLinkError('');
    try {
      const detail = await createOfficialProject({
        name: current.name, description: current.description, teacherId, groupSize: current.groupSize,
        studentIds: roster.filter((id): id is string => !!id),
        competencyWeights: Object.fromEntries(Object.entries(current.weights).map(([key, weight]) => [key, weight / 100])),
      });
      if (detail.teacher.id !== teacherId) throw new Error('O servidor devolveu um projeto de outro professor.');
      if (change((previous) => ({ ...previous, registration: 'closed', officialId: detail.id }))) setConfirmation(null);
    } catch (cause) {
      if (!current.templateId) setLinkUnconfirmed(true);
      setLinkError(adminError(cause));
    } finally {
      linkPending.current = false;
      setLinking(false);
    }
  }

  const confirmations = { open: 'Abrir inscrições?', close: 'Encerrar inscrições?', complete: 'Concluir projeto?' };
  const confirmationCard = confirmation && (linking ? <LoadingState message="A preparar o projeto…" /> : <ActionConfirmation title={confirmations[confirmation]}
    message={confirmation === 'close' && pending ? 'Os pedidos pendentes ficam por resolver.' : confirmation === 'complete' ? 'O projeto passa para concluído e fica disponível para avaliação.' : undefined}
    onConfirm={confirm} onCancel={() => setConfirmation(null)} />);
  const status = <AppCard style={ui.stackSmall}>
    <AppBadge label={project.stage === 'completed' ? projectStageLabels.completed : registrationLabels[registration]} />
    <AppText>{project.approvedIds.length} participantes aprovados</AppText>
    <AppText variant="caption" tone="secondary">Tamanho pretendido · {project.groupSize} elementos</AppText>
    {!!project.deliveryAt && <ProjectDates project={project} />}
  </AppCard>;
  const evaluation = <Section title="Avaliação">
    {project.stage === 'published' && <AppButton title="Concluir projeto" onPress={() => setConfirmation('complete')} />}
    {confirmation === 'complete' && confirmationCard}
    {project.stage === 'completed' && <>
      {project.evaluation && <Feedback success message="Avaliação guardada nesta sessão demonstrativa." />}
      <AppButton title={project.evaluation ? 'Rever avaliação' : 'Atribuir notas'} onPress={() => router.push({ pathname: '/teacher/project/evaluate', params: { id: project.id } })} />
    </>}
  </Section>;

  const serverProjectId = project.officialId ?? project.templateId;
  if (serverProjectId && session?.officialId) return <OfficialProjectScreen key={serverProjectId}
    id={serverProjectId} projectMetadata={project} registration={registration} teacherId={session.officialId} unitName={unitName}
    onTemplateWeights={(weights) => { if (!change((current) => ({ ...current, weights }))) throw new Error('Não foi possível guardar os pesos.'); }}
    onGroupsReady={(generation) => { if (!change((current) => restoreProjectGroups(current, generation))) throw new Error('Não foi possível atualizar os grupos dos alunos.'); }}
    registrationControls={<>
      {status}
      {!project.officialId && !confirmation && <AppButton title={registration === 'open' ? 'Encerrar inscrições' : 'Preparar geração'}
        variant="outline" disabled={!canLink} onPress={() => setConfirmation('close')} />}
      {confirmation === 'close' && confirmationCard}
      {!!linkError && <Feedback message={linkError} />}
      <Feedback message={error} />
    </>}
    evaluation={project.publication ? evaluation : undefined}
  />;

  return <ManagementPage title={project.name} subtitle={unitName} backTo="/teacher/projects">
    <AppCard style={ui.stackSmall}><AppBadge label={projectStageLabels[project.stage]} /><AppText>{project.description}</AppText></AppCard>
    <Section title="Inscrições">
      {status}
      {pending > 0 && <AppButton title={'Ver pedidos pendentes (' + pending + ')'} size="sm" variant="secondary"
        onPress={() => router.push({ pathname: '/teacher/requests', params: { projectId: project.id } })} />}
      {project.stage === 'draft' && <>
        <AppButton title="Editar rascunho" variant="outline" onPress={() => router.push({ pathname: '/teacher/project/new', params: { editId: project.id } })} />
        <AppButton title="Abrir inscrições" onPress={() => setConfirmation('open')} />
      </>}
      {project.stage === 'active' && registration === 'open' && <AppButton title="Encerrar inscrições" variant="outline" onPress={() => setConfirmation('close')} />}
      {confirmationCard}
      <Feedback message={error} />
    </Section>
    <Section title="Competências prioritárias"><AppCard><WeightEditor value={project.weights} /></AppCard></Section>
    <Section title="Grupos">
      {registration !== 'closed' ? <AppText tone="secondary">Encerra as inscrições para preparar a geração.</AppText>
        : canLink && session?.officialId ? <>
          <AppText tone="secondary">Envia a lista aprovada ao servidor para usar o matching oficial.</AppText>
          <AppButton title="Sincronizar participantes" loading={linking} disabled={linkUnconfirmed}
            onPress={() => void linkRoster(project, session.officialId!)} />
          {!!linkError && <Feedback message={linkError + ' Confirma os projetos do servidor antes de voltar a sincronizar.'} />}
        </> : <AppText tone="secondary">A geração exige uma conta oficial e participantes oficiais suficientes para grupos de quatro ou cinco.</AppText>}
    </Section>
  </ManagementPage>;
}

function SpecialtySummary({ scores }: { scores?: Parameters<typeof deriveSpecialty>[0] }) {
  const { primary, secondary, tied } = deriveSpecialty(scores);
  return <View style={ui.stackSmall}>
    <AppText variant="caption" tone={primary ? 'accent' : 'secondary'}>{primary ? specialtyLabels[primary.key] : 'Especialidade por identificar'}</AppText>
    {secondary && <AppText variant="caption" tone="secondary">Complementar · {specialtyLabels[secondary.key]}{tied ? ' · empate no perfil' : ''}</AppText>}
  </View>;
}

export function TeacherAgenda() {
  const units = useTeacherUnits();
  const [unitId, setUnitId] = useState('all');
  const [date, setDate] = useState('');
  const selected = date ? new Date(date) : null;
  const day = selected ? `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, '0')}-${String(selected.getDate()).padStart(2, '0')}` : '';
  return <ManagementPage title="Agenda" subtitle="Entregas e apresentações das tuas cadeiras." backTo="/teacher"><AppSelect label="Filtrar por cadeira" value={unitId} onChange={setUnitId} options={[{ value: 'all', label: 'Todas as minhas cadeiras' }, ...units.map((unit) => ({ value: unit.id, label: unit.name }))]} /><DateTimeField label="Consultar um dia" dateOnly value={date} onChange={setDate} />{date && <AppButton title="Ver próximos acontecimentos" variant="outline" onPress={() => setDate('')} />}<AgendaCards unitId={unitId} date={day} /></ManagementPage>;
}

export function TeacherEvaluation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects } = useTeacherProjects();
  const project = projects.find((item) => item.id === id);
  return <ManagementPage title="Avaliar projeto" backTo={project ? { pathname: '/teacher/project/[id]', params: { id: project.id } } : '/teacher/projects'}>{project?.stage === 'completed' ? <EvaluationForm project={project} /> : <EmptyState title="Avaliação indisponível" description="Conclui o projeto depois de publicar os grupos para preparar a avaliação." />}</ManagementPage>;
}
function EvaluationForm({ project }: { project: SprintProject }) {
  const { update } = useTeacherProjects();
  const { data } = useManagement();
  const [mode, setMode] = useState(project.evaluation?.mode ?? 'group');
  const [values, setValues] = useState(() => evaluationDraft(project, mode));
  const [review, setReview] = useState<Record<string, number> | null>(null);
  const [saved, setSaved] = useState(false);
  const { error, run, clearError } = useFeedback();
  const memberName = (id: string) => data.users.find((user) => user.id === id)?.name ?? 'Aluno indisponível';

  function edit(key: string, text: string) {
    setValues((current) => ({ ...current, [key]: text }));
    setReview(null);
    setSaved(false);
    clearError();
  }

  function save() {
    if (!review) return;
    if (run(() => update((state) => ({
      ...state,
      projects: state.projects.map((item) => {
        if (item.id !== project.id) return item;
        validateEvaluation(item, review);
        return { ...item, evaluation: { mode, grades: review } };
      }),
    })))) {
      setSaved(true);
      setReview(null);
    }
  }

  return <>
    <AppText variant="heading">{project.name}</AppText>
    <AppText variant="caption" tone="secondary">A nota aplica-se apenas a este projeto.</AppText>
    <SegmentedControl label="Tipo de avaliação" value={mode} onChange={(next) => {
      if (next === mode) return;
      setMode(next);
      setValues({});
      setReview(null);
      setSaved(false);
      clearError();
    }} options={[{ label: 'Nota de grupo', value: 'group' }, { label: 'Nota individual', value: 'individual' }]} />
    {project.proposal.map((group, index) => <AppCard key={index} style={ui.stack}>
      <AppText variant="heading">Grupo {index + 1}</AppText>
      {mode === 'group' ? <>
        <AppText variant="caption" tone="secondary">{group.map(memberName).join(' · ')}</AppText>
        <AppInput label="Nota do grupo (0–20)" keyboardType="decimal-pad" value={values[String(index)] ?? ''} maxLength={5} onChangeText={(text) => edit(String(index), text)} />
      </> : group.map((id) => <AppInput key={id} label={memberName(id)} placeholder="0–20" keyboardType="decimal-pad" maxLength={5} value={values[id] ?? ''} onChangeText={(text) => edit(id, text)} />)}
    </AppCard>)}
    <Feedback message={error} />
    {!review && <AppButton title="Rever avaliação" onPress={() => run(() => setReview(gradesFromDraft(project, mode, values)))} />}
    {review && <AppCard style={ui.stack}>
      <AppText variant="heading">Confirmar avaliação?</AppText>
      {project.proposal.map((group, index) => <View key={index} style={ui.stackSmall}>
        <AppText variant="label">Grupo {index + 1}{mode === 'group' ? ` · ${review[group[0]]} valores` : ''}</AppText>
        {mode === 'individual' && group.map((id) => <AppText key={id} variant="caption">{memberName(id)} · {review[id]} valores</AppText>)}
      </View>)}
      <AppButton title="Confirmar notas" onPress={save} />
      <AppButton title="Continuar a editar" variant="outline" onPress={() => setReview(null)} />
    </AppCard>}
    {saved && <Feedback success message="Avaliação guardada nesta sessão demonstrativa." />}
  </>;
}
export function TeacherProfile() {
  const { session, endSession } = useManagement();
  const { preference, setPreference } = useTheme();
  const units = useTeacherUnits();
  return <ManagementPage title="Perfil" subtitle="Dados e preferências do professor."><AppCard style={ui.stack}><Avatar name={session?.name ?? 'Professor'} /><AppText variant="heading">{session?.name}</AppText><AppText selectable>{session?.email}</AppText><AppText tone="secondary">{session?.teacherDetails?.department || 'Departamento não indicado'}</AppText></AppCard><Section title={`Cadeiras que leciona — ${units.length}`} description={session?.teacherDetails ? 'Seleção do registo demonstrativo. A associação oficial aguarda validação e integração.' : 'Associações fictícias do professor de demonstração.'}>{units.length ? units.map((unit) => <AppCard key={unit.id}><AppText>{unit.name}</AppText></AppCard>) : <EmptyState title="Sem cadeiras associadas" description="A associação oficial será disponibilizada pelo backend." />}</Section><Section title="Definições"><SegmentedControl label="Aparência" value={preference} onChange={setPreference} options={[{ label: 'Sistema', value: 'system' }, { label: 'Claro', value: 'light' }, { label: 'Escuro', value: 'dark' }]} /></Section><AppButton title="Terminar sessão" variant="outline" onPress={endSession} /></ManagementPage>;
}
