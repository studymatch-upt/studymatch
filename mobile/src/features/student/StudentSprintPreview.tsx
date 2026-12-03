import { deriveSpecialty, specialtyLabels } from './specialty';
import { useState } from 'react';
import { useCurrentTime } from '@/hooks/useCurrentTime';
import { AppBadge } from '@/components/AppBadge';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { useTeacherPreview } from '@/features/management/TeacherPreviewProvider';
import { useManagement } from '@/features/management/ManagementProvider';
import { Feedback, ui, useFeedback } from '@/features/management/ManagementUI';
import { projectEvents } from '@/features/management/sprintModel';
import { CalendarCard } from './CalendarCard';
import { StudentPage } from './StudentPage';

export function StudentSprintPreview() {
  const { projects, requests, update } = useTeacherPreview();
  const { data } = useManagement();
  const [studentId, setStudentId] = useState('student-12');
  const { error, run } = useFeedback();
  const now = useCurrentTime();
  const student = data.users.find(({ id }) => id === studentId);
  const participation = projects.filter((project) => project.approvedIds.includes(studentId));
  function requestJoin(projectId: string) { run(() => update((state) => {
    const project = state.projects.find(({ id }) => id === projectId);
    if (!project || project.registration !== 'open' || Date.parse(project.registrationDeadline) <= Date.now() || project.approvedIds.length >= project.capacity) throw new Error('As inscrições deste projeto estão encerradas.');
    if (project.approvedIds.includes(studentId) || state.requests.some((request) => request.projectId === projectId && request.studentId === studentId)) throw new Error('Já existe um pedido ou inscrição para este aluno demonstrativo.');
    return { ...state, requests: [...state.requests, { id: `preview-${projectId}-${studentId}`, projectId, studentId, studentName: student?.name ?? 'Aluno de demonstração', requestedAt: new Date().toISOString(), status: 'pending' }] };
  })); }
  return <StudentPage title="Inscrições · demonstração" detail>
    <Feedback message="Preview de desenvolvimento com uma identidade fictícia separada da tua conta. Não altera os dados do aluno autenticado ou dos alunos de teste. Os exemplos são partilhados com o espaço demonstrativo do Professor apenas em memória." />
    {!__DEV__ ? <EmptyState title="Preview indisponível" description="Este percurso só está disponível em desenvolvimento." /> : <>
      <AppSelect label="Aluno do exemplo" value={studentId} onChange={setStudentId} options={[{ value: 'student-12', label: 'Tiago Ramos · pedir participação' }, { value: 'student-1', label: 'Ana Silva · inscrição aprovada' }]} />
      <Feedback message={error} />
      {projects.filter((project) => project.stage !== 'draft').map((project) => {
        const request = requests.find((item) => item.projectId === project.id && item.studentId === studentId);
        const approved = project.approvedIds.includes(studentId);
        const groupIndex = project.stage === 'published' || project.stage === 'completed' ? project.proposal.findIndex((group) => group.includes(studentId)) : -1;
        const closed = project.registration !== 'open' || Date.parse(project.registrationDeadline) <= now || project.approvedIds.length >= project.capacity;
        return <AppCard key={project.id} style={ui.stack}><AppText variant="heading">{project.name}</AppText><AppText>{project.description}</AppText><AppText variant="caption">{data.units.find((unit) => unit.id === project.unitId)?.name} · {data.users.find((user) => user.id === project.teacherId)?.name}</AppText><AppText variant="caption">Entrega: {new Date(project.deliveryAt).toLocaleString('pt-PT')} · Apresentação: {new Date(project.presentationAt).toLocaleString('pt-PT')}</AppText><AppText variant="caption" tone="secondary">{project.approvedIds.length}/{project.capacity} participantes · {requests.filter((item) => item.projectId === project.id && item.status === 'pending').length} pedidos pendentes</AppText>
          {approved ? <><AppBadge label="Inscrição aprovada" status="success" /><AppText>{groupIndex < 0 ? 'Os grupos ainda não foram publicados.' : `Grupo ${groupIndex + 1} · publicado na demonstração`}</AppText>{groupIndex >= 0 && project.proposal[groupIndex].map((id) => <AppText key={id} variant="caption">{data.users.find((user) => user.id === id)?.name ?? 'Aluno de exemplo'} · {(() => { const result = deriveSpecialty(data.users.find((user) => user.id === id)?.scores); return result.primary ? specialtyLabels[result.primary.key] + (result.secondary ? ' · ' + specialtyLabels[result.secondary.key] : '') : 'Sem especialidade conhecida'; })()}</AppText>)}</> : request ? <AppBadge label={request.status === 'pending' ? 'Pedido pendente' : request.status === 'rejected' ? 'Pedido rejeitado' : 'Inscrição aprovada'} status={request.status === 'pending' ? 'warning' : 'neutral'} /> : <AppButton title={closed ? 'Inscrições encerradas' : 'Pedir para participar · demo'} disabled={closed} onPress={() => requestJoin(project.id)} />}
        </AppCard>;
      })}
      <CalendarCard events={projectEvents(participation)} participatingProjectIds={participation.map(({ id }) => id)} sourceAvailable />
    </>}
  </StudentPage>;
}
