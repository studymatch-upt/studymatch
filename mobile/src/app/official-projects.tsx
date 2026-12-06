import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { adminError, listAdminTeachers } from '@/features/admin/adminApi';
import type { AdminUser } from '@/features/admin/adminModel';
import { listOfficialProjects, type OfficialProject } from '@/features/management/projectApi';
import { StudentPage, studentStyles } from '@/features/student/StudentPage';

export default function OfficialProjects() {
  const router = useRouter();
  const [teachers, setTeachers] = useState<AdminUser[]>([]);
  const [selection, setSelection] = useState({ teacherId: '' });
  const { teacherId } = selection;
  const [projects, setProjects] = useState<OfficialProject[]>([]);
  const [error, setError] = useState('');
  const [loadingTeachers, setLoadingTeachers] = useState(true);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (teacherId) return;
    let active = true;
    listAdminTeachers().then((items) => {
      if (active) setTeachers(items);
    }).catch((cause) => {
      if (active) setError(adminError(cause));
    }).finally(() => {
      if (active) setLoadingTeachers(false);
    });
    return () => { active = false; };
  }, [teacherId, attempt]);

  useFocusEffect(useCallback(() => {
    const { teacherId } = selection;
    if (!teacherId) return;
    let active = true;
    setLoadingProjects(true);
    setError('');
    listOfficialProjects(teacherId).then((items) => {
      if (active) setProjects(items);
    }).catch((cause) => {
      if (active) setError(adminError(cause));
    }).finally(() => {
      if (active) setLoadingProjects(false);
    });
    return () => { active = false; };
  }, [selection]));

  const loading = loadingTeachers || loadingProjects;
  return (
    <StudentPage title="Projetos do professor" subtitle="Projetos do servidor · modo de demonstração" detail backTo="/">
      <AppSelect label="Professor" disabled={loadingTeachers} value={teacherId}
        options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.name }))}
        onChange={(id) => { setSelection({ teacherId: id }); setProjects([]); setError(''); setLoadingProjects(true); }} />
      {!!teacherId && <AppButton title="Criar projeto" onPress={() => router.push({ pathname: '/official-project/new', params: { teacherId } })} />}
      {loading && <LoadingState message={loadingTeachers ? 'A carregar professores…' : 'A carregar projetos…'} />}
      {!!error && <>
        <AppText accessibilityLiveRegion="polite">{error}</AppText>
        <AppButton title="Tentar novamente" onPress={() => {
          setError('');
          if (teacherId) setSelection({ teacherId });
          else { setLoadingTeachers(true); setAttempt((value) => value + 1); }
        }} />
      </>}
      {!loading && !error && !projects.length && <EmptyState title={teacherId ? 'Sem projetos' : 'Seleciona um professor'}
        description={teacherId ? 'O servidor ainda não devolveu projetos para este professor.' : 'Escolhe o professor para consultar os seus projetos.'} />}
      {projects.map((project) => (
        <AppCard key={project.id} style={studentStyles.stack}>
          <AppText variant="heading">{project.name}</AppText>
          <AppText tone="secondary">{project.studentCount} {project.studentCount === 1 ? 'aluno' : 'alunos'} · {project.groupCount} {project.groupCount === 1 ? 'grupo' : 'grupos'}</AppText>
          <AppButton title="Abrir projeto" accessibilityLabel={`Abrir projeto ${project.name}`} variant="secondary" disabled={loading}
            onPress={() => router.push({ pathname: '/official-project/[id]', params: { id: project.id } })} />
        </AppCard>
      ))}
    </StudentPage>
  );
}
