import { useRef, useState, type ComponentRef } from 'react';
import { Alert, Keyboard, Pressable, View, type ScrollView } from 'react-native';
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
import { makeWeights, validateWeights } from './model';
import { useTeacherProjects, useTeacherUnits } from './teacherCatalog';
import { agendaGroups, evaluationDraft, gradesFromDraft, previewProposal, projectEvents, projectStageLabels, registrationLabels, reviewRequest, syncPresentationDay, validateEvaluation, validateProposal, validateProjectDetails, validateProjectSchedule, validateSprintProject, type SprintProject } from './sprintModel';

const formatAt = (value: string) => new Date(value).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short' });
const effectiveRegistration = (project: SprintProject, now: number) => project.registration === 'open' && Date.parse(project.registrationDeadline) <= now ? 'closed' : project.registration;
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
    <AppText variant="caption">{registration === 'open' || project.stage === 'draft'
      ? `Inscrições até ${formatAt(project.registrationDeadline)}`
      : `Entrega · ${formatAt(project.deliveryAt)}`}</AppText>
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

export function TeacherHome() {
  const { projects, requests } = useTeacherProjects();
  const units = useTeacherUnits();
  const { data } = useManagement();
  const router = useRouter();
  return <ManagementPage title="Olá, Professor">
    <View style={ui.wrap}><Metric value={__DEV__ ? data.users.filter((user) => user.role === 'aluno' && user.unitIds.some((id) => units.some((unit) => unit.id === id))).length : null} label="Alunos associados" /><Metric value={__DEV__ ? projects.filter((project) => project.stage !== 'completed' && project.stage !== 'draft').length : null} label="Projetos ativos" /><Metric value={__DEV__ ? requests.filter((request) => request.status === 'pending' && projects.some(({ id }) => id === request.projectId)).length : null} label="Pedidos pendentes" /></View>
    <AppCard style={ui.stack}><AppText variant="heading">Ações rápidas</AppText><AppButton title="Projetos do servidor" onPress={() => router.push('/official-projects')} /><AppButton title="Criar rascunho · demo" variant="outline" onPress={() => router.push('/teacher/project/new')} /><AppButton title="Ver pedidos" variant="secondary" onPress={() => router.push('/teacher/requests')} /><AppButton title="Consultar alunos" variant="outline" size="sm" onPress={() => router.push('/teacher/students')} /></AppCard>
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
  return <ManagementPage title="Projetos" subtitle="Inscrições e avaliação · demonstração"><AppButton title="Projetos do servidor" onPress={() => router.push('/official-projects')} /><AppButton title="Criar rascunho · demo" variant="outline" onPress={() => router.push('/teacher/project/new')} /><AppInput label="Pesquisar projetos" value={query} onChangeText={setQuery} placeholder="Nome do projeto" />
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
  const [sameDay, setSameDay] = useState(() => !!initial?.deliveryAt && !!initial?.presentationAt
    && new Date(initial.deliveryAt).toDateString() === new Date(initial.presentationAt).toDateString());
  const { colors } = useTheme();
  const { error, run } = useFeedback();
  const patch = (change: Partial<SprintProject>) => setForm((current) => ({ ...current, ...change }));
  const project = {
    ...form, teacherId: owner?.id, name: form.name.trim(), description: form.description.trim(),
    location: form.location.trim(), capacity: Number(capacity),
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
          <AppText>{project.capacity} lugares</AppText>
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
  const units = useTeacherUnits();
  const project = projects.find((item) => item.id === id);
  const router = useRouter();

  function change(action: (project: SprintProject) => SprintProject) {
    try {
      update((state) => ({
        ...state,
        projects: state.projects.map((item) => item.id === id ? action(item) : item),
      }));
    } catch (cause) {
      Alert.alert('Ação indisponível', cause instanceof Error ? cause.message : 'Tenta novamente.');
    }
  }

  function confirm(action: 'open' | 'close' | 'publish' | 'complete') {
    const labels = { open: 'Abrir inscrições?', close: 'Encerrar inscrições?', publish: 'Publicar grupos?', complete: 'Concluir projeto?' };
    const message = action === 'close' && pending > 0
      ? 'Os pedidos pendentes ficam por resolver.'
      : action === 'publish' ? 'O aluno de demonstração poderá consultar o grupo na sua área de inscrições.' : undefined;
    Alert.alert(labels[action], message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmar', onPress: () => change((current) => {
        if (action === 'open' && current.stage === 'draft') {
          validateSprintProject(current, units.map(({ id }) => id));
          return { ...current, stage: 'active', registration: 'open' };
        }
        if (action === 'close' && current.stage === 'active') return { ...current, registration: 'closed' };
        if (action === 'publish' && current.stage === 'review') {
          validateProposal(current, current.proposal);
          return { ...current, stage: 'published' };
        }
        if (action === 'complete' && current.stage === 'published') return { ...current, stage: 'completed' };
        throw new Error('Esta ação já não está disponível para o estado atual do projeto.');
      }) },
    ]);
  }

  function simulate() {
    change((current) => {
      if (current.stage !== 'active' || effectiveRegistration(current, Date.now()) !== 'closed') {
        throw new Error('A proposta de exemplo só está disponível para o projeto Biblioteca com as inscrições encerradas.');
      }
      const next = { ...current, registration: 'closed' as const };
      const proposal = previewProposal(next);
      if (!proposal) throw new Error('A proposta demonstrativa não corresponde aos participantes aprovados.');
      validateProposal(next, proposal);
      return { ...next, proposal: proposal.map((group) => [...group]), stage: 'review' };
    });
  }

  if (!project) return <ManagementPage title="Projeto indisponível" backTo="/teacher/projects">
    <EmptyState title="Projeto não encontrado" description="Volta à lista para escolher um projeto." />
  </ManagementPage>;

  const registration = effectiveRegistration(project, now);
  const pending = requests.filter((request) => request.projectId === project.id && request.status === 'pending').length;
  const canShowProposal = previewProposal(project) !== null;
  const hasGroups = ['review', 'published', 'completed'].includes(project.stage);


  return <ManagementPage title={project.name} backTo="/teacher/projects">
    <Section title="Informações gerais">
      <AppCard style={ui.stackSmall}>
        <AppText variant="label">{units.find(({ id }) => id === project.unitId)?.name}</AppText>
        <AppBadge label={projectStageLabels[project.stage]} status="info" />
        <AppText>{project.description}</AppText>
      </AppCard>
    </Section>
    <Section title="Inscrições">
      <AppCard style={ui.stackSmall}>
        <AppBadge label={registrationLabels[registration]} />
        <AppText>{project.approvedIds.length}/{project.capacity} participantes aprovados</AppText>
        <AppText variant="caption" tone="secondary">Máximo de {project.groupSize} alunos por grupo</AppText>
      </AppCard>
      {pending > 0 && <AppButton title={`Ver pedidos pendentes (${pending})`} size="sm" variant="secondary"
        onPress={() => router.push({ pathname: '/teacher/requests', params: { projectId: project.id } })} />}
      {project.stage === 'draft' && <>
        <AppButton title="Editar rascunho" variant="outline" onPress={() => router.push({ pathname: '/teacher/project/new', params: { editId: project.id } })} />
        <AppButton title="Abrir inscrições" onPress={() => confirm('open')} />
      </>}
      {project.stage === 'active' && registration === 'open' && <AppButton title="Encerrar inscrições" variant="outline" onPress={() => confirm('close')} />}
    </Section>
    <Section title="Datas"><AppCard><ProjectDates project={project} /></AppCard></Section>
    <Section title="Competências prioritárias"><AppCard><WeightEditor value={project.weights} /></AppCard></Section>
    <Section title="Grupos">
      {hasGroups ? <>
        <AppText variant="caption" tone="secondary">{project.stage === 'review' ? 'Proposta de exemplo em revisão' : 'Grupos publicados na demonstração'}</AppText>
        <GroupCards project={project} />
        {project.stage === 'review' && <AppButton title="Publicar grupos" onPress={() => confirm('publish')} />}
      </> : project.stage === 'active' && registration === 'closed' ? (
        canShowProposal ? <AppButton title="Consultar proposta de exemplo" onPress={simulate} /> : <AppText tone="secondary">
          {project.id === 'sprint-demo' ? 'Há propostas para o elenco inicial e para o elenco com a Leonor. Podes repor os exemplos no Perfil.' : 'A simulação deste projeto estará disponível com a integração do servidor.'}
        </AppText>
      ) : <AppText tone="secondary">A proposta de grupos fica disponível após o encerramento das inscrições.</AppText>}
    </Section>
    <Section title="Avaliação">
      {project.stage === 'published' && <AppButton title="Concluir projeto" onPress={() => confirm('complete')} />}
      {project.stage === 'completed' ? <>
        {project.evaluation && <Feedback success message="Avaliação guardada nesta sessão demonstrativa." />}
        <AppButton title={project.evaluation ? 'Rever avaliação' : 'Avaliar projeto'} onPress={() => router.push({ pathname: '/teacher/project/evaluate', params: { id: project.id } })} />
      </> : <AppText tone="secondary">Disponível após concluir o projeto.</AppText>}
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

function GroupCards({ project }: { project: SprintProject }) {
  const { data } = useManagement();
  return <>{project.proposal.map((group, index) => {
    const members = group.map((id) => data.users.find((user) => user.id === id));
    return <AppCard key={index} style={ui.stack}>
      <View style={ui.spread}><AppText variant="heading">Grupo {index + 1}</AppText><AppBadge label={`${group.length} alunos`} /></View>
      {members.map((member, position) => <View key={group[position]} style={ui.row}>
        <Avatar name={member?.name ?? 'Aluno'} />
        <View style={ui.flex}><AppText variant="label">{member?.name ?? 'Aluno indisponível'}</AppText><SpecialtySummary scores={member?.scores} /></View>
      </View>)}
      <AppText variant="label">Média das competências</AppText>
      {data.competencies.map(({ key, title }) => {
        const scores = members.map((member) => member?.scores?.[key]).filter((value): value is number =>
          typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100);
        return scores.length
          ? <ProgressBar key={key} label={scores.length === members.length ? title : `${title} · ${scores.length}/${members.length} perfis`}
              value={scores.reduce((total, score) => total + score, 0) / scores.length} />
          : <AppText key={key} variant="caption" tone="secondary">{title} · Sem dados</AppText>;
      })}
      <View style={ui.stackSmall}>
        <AppText variant="label">Porque foram agrupados?</AppText>
        <AppText variant="caption" tone="secondary">A explicação estará disponível quando o servidor enviar os motivos da proposta.</AppText>
      </View>
    </AppCard>;
  })}</>;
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
  const { reset } = useTeacherProjects();
  const { preference, setPreference } = useTheme();
  const units = useTeacherUnits();
  return <ManagementPage title="Perfil" subtitle="Dados e preferências do professor."><AppCard style={ui.stack}><Avatar name={session?.name ?? 'Professor'} /><AppText variant="heading">{session?.name}</AppText><AppText selectable>{session?.email}</AppText><AppText tone="secondary">{session?.teacherDetails?.department || 'Departamento não indicado'}</AppText></AppCard><Section title={`Cadeiras que leciona — ${units.length}`} description={session?.teacherDetails ? 'Seleção do registo demonstrativo. A associação oficial aguarda validação e integração.' : 'Associações fictícias do professor de demonstração.'}>{units.length ? units.map((unit) => <AppCard key={unit.id}><AppText>{unit.name}</AppText></AppCard>) : <EmptyState title="Sem cadeiras associadas" description="A associação oficial será disponibilizada pelo backend." />}</Section><Section title="Definições"><SegmentedControl label="Aparência" value={preference} onChange={setPreference} options={[{ label: 'Sistema', value: 'system' }, { label: 'Claro', value: 'light' }, { label: 'Escuro', value: 'dark' }]} />{__DEV__ && <AppButton title="Repor exemplos desta sessão" variant="outline" onPress={reset} />}</Section><AppButton title="Terminar sessão" variant="outline" onPress={endSession} /></ManagementPage>;
}
