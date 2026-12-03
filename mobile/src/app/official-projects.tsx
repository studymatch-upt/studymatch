import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { StudentPage } from '@/features/student/StudentPage';
import { AppSelect } from '@/components/AppSelect';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppText } from '@/components/AppText';
import { LoadingState } from '@/components/LoadingState';
import { adminError, listAdminTeachers } from '@/features/admin/adminApi';
import type { AdminUser } from '@/features/admin/adminModel';
import { listOfficialProjects, readOfficialProject, type OfficialProject } from '@/features/management/projectApi';
export default function OfficialProjects() {
  const router = useRouter(); const [teachers, setTeachers] = useState<AdminUser[]>([]); const [teacherId, setTeacherId] = useState(''); const [projects, setProjects] = useState<OfficialProject[]>([]); const [detail, setDetail] = useState<Awaited<ReturnType<typeof readOfficialProject>> | null>(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const [attempt, setAttempt] = useState(0);
  useEffect(() => { let active = true; const load = teacherId ? listOfficialProjects(teacherId).then((value) => { if (active) setProjects(value); }) : listAdminTeachers().then((value) => { if (active) setTeachers(value); }); load.catch((cause) => { if (active) setError(adminError(cause)); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [teacherId, attempt]);
  async function show(id: string) { setLoading(true); setError(''); try { setDetail(await readOfficialProject(id)); } catch (cause) { setError(adminError(cause)); } finally { setLoading(false); } }
  return <StudentPage title="Projetos do servidor" detail><AppText tone="secondary">Consulta do modelo anterior. A API não indica elegibilidade, publicação, cadeira ou datas. Estes grupos não são apresentados como grupos definitivos do Aluno.</AppText><AppSelect disabled={loading} label="Professor devolvido pelo servidor" value={teacherId} options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.name }))} onChange={(id) => { setTeacherId(id); setDetail(null); setProjects([]); setError(''); setLoading(true); }} />{loading && <LoadingState />}{!!error && <><AppText>{error}</AppText><AppButton title="Tentar novamente" onPress={() => { setLoading(true); setError(''); setAttempt(attempt + 1); }} /></>}{!loading && !error && !projects.length && <AppText tone="secondary">{teacherId ? 'Sem projetos deste professor.' : 'Seleciona um professor. Se a lista estiver vazia, não há professores disponíveis.'}</AppText>}{projects.map((project) => <AppCard key={project.id}><AppText variant="heading">{project.name}</AppText><AppText>{project.studentCount} alunos · {project.groupCount} grupos do modelo anterior</AppText><AppButton title="Consultar" disabled={loading} variant="secondary" onPress={() => show(project.id)} /></AppCard>)}{detail && <AppCard><AppText variant="heading">{detail.name}</AppText><AppText>{detail.teacher.name}</AppText><AppText>{detail.description}</AppText>{detail.groups.map((group) => <AppText key={group.id}>{group.name}: {group.members.map((member) => member.name).join(', ')}</AppText>)}</AppCard>}<AppButton title="Voltar" variant="outline" onPress={() => router.back()} /></StudentPage>;
}
