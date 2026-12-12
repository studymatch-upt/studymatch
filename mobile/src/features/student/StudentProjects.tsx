import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { AppBadge } from '@/components/AppBadge';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useAdmin } from '@/features/admin/AdminProvider';
import { dateLabel, GeneratedGroupCard } from '@/features/management/OfficialGeneration';
import { officialAccountId } from '@/features/management/rolePreview';
import { studentGroups, studentProjectEvents, studentProjectGrade, submitJoinRequest, viewerProjectStatus } from '@/features/management/demoIntegration';
import { Feedback, useFeedback } from '@/features/management/ManagementUI';
import type { SprintProject } from '@/features/management/sprintModel';
import { useTeacherPreview } from '@/features/management/TeacherPreviewProvider';
import { useCurrentTime } from '@/hooks/useCurrentTime';
import { useDemoSession } from './DemoSession';
import { formatGrade } from './academicGrades';
import { StudentPage, studentStyles as styles } from './StudentPage';

function useStudentProjects() {
  const { identity, official, studentActive } = useDemoSession();
  const { preview } = useAdmin();
  const state = useTeacherPreview();
  const officialId = official ? officialAccountId(official.student.id) : null;
  const account = preview.users.find(({ id, role }) => role === 'STUDENT' && id === officialId);
  const student = !__DEV__ || !studentActive ? null : officialId ? account ?? null
    : identity ? { id: 'local:' + identity.email, name: identity.name || identity.email } : null;
  return { ...state, student, preview };
}

export function useStudentCalendar() {
  const { projects, student } = useStudentProjects();
  return student ? {
    events: studentProjectEvents(projects, student.id),
    participatingProjectIds: projects.filter(({ approvedIds }) => approvedIds.includes(student.id)).map(({ id }) => id),
    sourceAvailable: true,
  } : {};
}

const projectTabs = [{ label: 'Disponíveis', value: 'available' }, { label: 'Inscrições', value: 'registrations' }] as const;
const groupTabs = [{ label: 'Ativos', value: 'active' }, { label: 'Concluídos', value: 'completed' }] as const;
const statuses = {
  open: { label: 'Inscrições abertas', status: 'info' },
  closed: { label: 'Inscrições encerradas', status: 'neutral' },
  pending: { label: 'Pedido pendente', status: 'warning' },
  accepted: { label: 'Inscrição aprovada', status: 'success' },
  rejected: { label: 'Pedido rejeitado', status: 'neutral' },
} as const;

export function StudentProjects() {
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const selection = tab === 'registrations' ? 'registrations' : 'available';
  const { projects, requests, preview, student, officialLoading, officialError, reloadOfficial } = useStudentProjects();
  const now = useCurrentTime();
  const groups = student ? studentGroups(projects, student.id) : [];
  const visible = student ? projects.filter((project) => {
    const status = viewerProjectStatus(project, requests, student.id, now);
    return selection === 'available' ? status === 'open' : ['accepted', 'rejected', 'pending'].includes(status);
  }) : [];

  return <StudentPage title="Projetos">
    <SegmentedControl label="Lista de projetos" value={selection} options={projectTabs} onChange={(value) => router.setParams({ tab: value })} />
    {selection === 'registrations' && officialError && <>
      <Feedback message="Não foi possível atualizar todos os projetos do servidor." />
      <AppButton title="Tentar novamente" variant="outline" size="sm" disabled={officialLoading} onPress={reloadOfficial} />
    </>}
    {visible.length ? visible.map((project) => student && <AppCard key={project.id} style={styles.stack}>
      <AppText variant="heading">{project.name}</AppText>
      <ProjectMetadata project={project} preview={preview} />
      <AppBadge {...statuses[viewerProjectStatus(project, requests, student.id, now)]} />
      <ProjectGrade project={project} studentId={student.id} />
      {groups.filter(({ project: assigned }) => assigned.id === project.id).map(({ id, group }) => (
        <AppText key={id} variant="label" tone="accent">{group.name}</AppText>
      ))}
      <AppButton title="Abrir projeto" size="sm" variant="outline" onPress={() => router.push({ pathname: '/student/project/[id]', params: { id: project.id } })} />
    </AppCard>) : selection === 'registrations' && officialLoading ? <LoadingState message="A carregar os teus projetos…" /> : <EmptyState title={selection === 'available' ? 'Sem projetos disponíveis' : 'Ainda sem inscrições'}
      description={selection === 'available' ? 'Os projetos com vagas e inscrições abertas vão aparecer aqui.' : 'Os teus pedidos e inscrições aparecem aqui.'} />}
  </StudentPage>;
}

function ProjectGrade({ project, studentId }: { project: SprintProject; studentId: string }) {
  if (project.stage !== 'completed' || !project.approvedIds.includes(studentId)) return null;
  const grade = studentProjectGrade(project, studentId);
  return <View style={styles.copy}>
    <AppText variant="caption" tone="secondary">Nota do projeto</AppText>
    <AppText variant="heading" tone={grade === undefined ? 'secondary' : 'accent'}>{grade === undefined ? 'Por avaliar' : `${formatGrade(grade)} / 20`}</AppText>
  </View>;
}

function ProjectMetadata({ project, preview }: { project: SprintProject; preview: ReturnType<typeof useAdmin>['preview'] }) {
  const names = [preview.units.find(({ id }) => id === project.unitId)?.name,
    preview.users.find(({ id }) => id === project.teacherId)?.name].filter(Boolean);
  return <>
    {!!names.length && <AppText tone="secondary">{names.join(' · ')}</AppText>}
    {!!project.registrationDeadline && <AppText variant="caption" tone="secondary">{'Inscrições até ' + dateLabel(project.registrationDeadline)}</AppText>}
    {!!project.deliveryAt && <AppText variant="caption" tone="secondary">{'Entrega · ' + dateLabel(project.deliveryAt)}</AppText>}
    {!!project.presentationAt && <AppText variant="caption" tone="secondary">{'Apresentação · ' + dateLabel(project.presentationAt) + (project.location ? ' · ' + project.location : '')}</AppText>}
  </>;
}

export function StudentProjectDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects, requests, preview, student, update } = useStudentProjects();
  const { error, run } = useFeedback();
  const now = useCurrentTime();
  const project = student ? projects.find((item) => item.id === id && item.stage !== 'draft'
    && (!item.officialId || item.approvedIds.includes(student.id))) : undefined;
  const status = project && student ? viewerProjectStatus(project, requests, student.id, now) : 'closed';

  const assignedGroup = project && student ? studentGroups([project], student.id)[0] : undefined;

  function requestJoin() {
    if (!student) return;
    run(() => update((state) => {
      const current = state.projects.find((item) => item.id === id);
      if (!current) throw new Error('Projeto indisponível.');
      return { ...state, requests: submitJoinRequest(current, state.requests, student, Date.now()) };
    }));
  }

  return <StudentPage detail title={project?.name ?? 'Projeto indisponível'} backTo="/student/projects">
    {project ? <AppCard style={styles.stack}>
      <ProjectMetadata project={project} preview={preview} />
      <AppText>{project.description}</AppText>
      <AppBadge {...statuses[status]} />
      {student && <ProjectGrade project={project} studentId={student.id} />}
      {assignedGroup && <AppButton title={'Ver o meu grupo · ' + assignedGroup.group.name} variant="secondary"
        onPress={() => router.push({ pathname: '/student/group/[id]', params: { id: assignedGroup.id } })} />}
      {status === 'open' && <AppButton title="Pedir participação" onPress={requestJoin} />}
      <Feedback message={error} />
    </AppCard> : <EmptyState title="Projeto indisponível" description="Volta à lista para consultar os projetos disponíveis para a tua conta." />}
  </StudentPage>;
}

export function StudentGroups() {
  const router = useRouter();
  const { status } = useLocalSearchParams<{ status?: string }>();
  const tab = status === 'completed' ? 'completed' : 'active';
  const { projects, student, preview, officialLoading, officialError, reloadOfficial } = useStudentProjects();
  const groups = student ? studentGroups(projects, student.id).filter(({ project }) => (project.stage === 'completed') === (tab === 'completed')) : [];
  return <StudentPage title="Os meus grupos">
    <SegmentedControl label="Lista de grupos" options={groupTabs} value={tab} onChange={(value) => router.setParams({ status: value })} />
    {officialError && <>
      <Feedback message="Não foi possível atualizar todos os teus grupos." />
      <AppButton title="Tentar novamente" variant="outline" size="sm" disabled={officialLoading} onPress={reloadOfficial} />
    </>}
    {groups.length ? groups.map(({ id, group, project }) => <AppCard key={id} style={styles.stack}>
      <AppText variant="heading">{group.name}</AppText>
      <AppText>{project.name}</AppText>
      <AppText variant="caption" tone="secondary">{preview.units.find((unit) => unit.id === project.unitId)?.name}</AppText>
      {student && <ProjectGrade project={project} studentId={student.id} />}
      <AppButton title="Abrir grupo" variant="outline" size="sm" onPress={() => router.push({ pathname: '/student/group/[id]', params: { id } })} />
    </AppCard>) : officialLoading ? <LoadingState message="A carregar os teus grupos…" /> : !officialError && <EmptyState title={tab === 'completed' ? 'Ainda sem grupos concluídos' : 'Ainda sem grupos ativos'}
      description={tab === 'completed' ? 'Os teus grupos terminados aparecem aqui.' : 'O teu grupo fica disponível quando o professor gerar os grupos.'} />}
  </StudentPage>;
}

export function StudentGroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects, student, preview } = useStudentProjects();
  const result = student ? studentGroups(projects, student.id).find((item) => item.id === id) : undefined;
  return <StudentPage detail title={result?.project.name ?? 'Grupo indisponível'} backTo="/student/groups"
    subtitle={preview.units.find(({ id }) => id === result?.project.unitId)?.name}>
    {result && student ? <>
      {result.project.stage === 'completed' && <AppCard><ProjectGrade project={result.project} studentId={student.id} /></AppCard>}
      <GeneratedGroupCard group={result.group} />
    </>
      : <EmptyState title="Grupo indisponível" description="Volta à lista para consultar os teus grupos." />}
  </StudentPage>;
}
