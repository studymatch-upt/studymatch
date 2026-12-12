import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionConfirmation } from '@/components/ActionConfirmation';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useTeacherPreview } from '@/features/management/TeacherPreviewProvider';
import { AppBadge } from '@/components/AppBadge';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { formatGrade, histories } from '@/features/student/academicGrades';
import { competencies } from '@/features/student/questionnaire';
import { getStudentEnrollments } from '@/features/student/studentApi';
import { useTheme } from '@/theme/ThemeProvider';
import { adminError, readStudentSpecialty } from './adminApi';
import { principalSpecialty, roleLabels, searchUsers, type AdminRole, type AdminResource, type AdminUser } from './adminModel';
import { useAdmin } from './AdminProvider';
import { useAdminSession } from './AdminSession';
import { AdminAvatar, AdminGrid, AdminTile, AdminMetric, AdminNotice, AdminPage, adminStyles as ui, ResourceState } from './AdminUI';
import { TeacherList } from './TeacherScreens';
import { assertAccountDeletion } from './demoDependencies';
import { accountFields } from './teacherModel';

export function AdminHome() {
  const { students, teachers, units } = useAdmin();
  const router = useRouter();
  const count = (resource: AdminResource<unknown>) => resource.status === 'ready' ? resource.items.length : null;
  return <AdminPage title="Olá, Administrador">
    <View style={ui.wrap}>
      <AdminMetric label="Alunos" value={count(students)} />
      <AdminMetric label="Professores" value={count(teachers)} />
      <AdminMetric label="Cadeiras" value={count(units)} />
    </View>
    <AppCard style={ui.stack}>
      <AppText variant="heading">Ações rápidas</AppText>
      <AppButton title="Adicionar professor" variant="secondary" onPress={() => router.push('/admin/teacher/edit')} />
      <AppButton title="Criar cadeira" variant="secondary" onPress={() => router.push('/admin/course/edit')} />
    </AppCard>
    {[students, teachers, units].some((resource) => resource.status === 'loading') && <LoadingState message="A atualizar indicadores…" />}
    {[students, teachers, units].some((resource) => resource.status === 'error') && <AdminNotice message="Alguns indicadores estão indisponíveis. Abre a respetiva lista para ver o erro e tentar novamente." />}
  </AdminPage>;
}
export function AdminUsers() {
  const { role } = useLocalSearchParams<{ role?: AdminRole }>();
  const { students } = useAdmin();
  const router = useRouter();
  const selection = role === 'STUDENT' ? 'STUDENT' : 'TEACHER';
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('all');
  const users = searchUsers(students.items, 'STUDENT', query)
    .filter((user) => year === 'all' || user.curricularYear === Number(year));
  return <AdminPage title="Contas">
    <SegmentedControl label="Tipo de conta" value={selection}
      options={[{ value: 'TEACHER', label: 'Professores' }, { value: 'STUDENT', label: 'Alunos' }]}
      onChange={(value) => { router.setParams({ role: value }); setQuery(''); }} />
    <AppInput label="Pesquisar por nome" placeholder="Nome ou email" value={query} onChangeText={setQuery} autoCorrect={false} />
    {selection === 'TEACHER' ? <TeacherList query={query} /> : <>
      <AppSelect label="Ano curricular" value={year} onChange={setYear} options={[
        { value: 'all', label: 'Todos os anos' },
        ...Array.from({ length: 5 }, (_, index) => ({ value: String(index + 1), label: (index + 1) + '.º ano' })),
      ]} />
      <ResourceState resource={students} empty="Sem alunos">
        {users.length ? <AdminGrid>{users.map((user) => (
          <AdminTile key={user.id} name={user.name} subtitle={user.degree || user.studentNumber || user.email} action="Editar perfil"
            onPress={() => router.push({ pathname: '/admin/user/[id]', params: { id: user.id, role: user.role } })} />
        ))}</AdminGrid> : <EmptyState title="Sem resultados" description="Experimenta outro nome ou ano." />}
      </ResourceState>
    </>}
  </AdminPage>;
}
export function AdminProfile() {
  const { session, endSession } = useAdminSession();
  const { resolvedTheme, setPreference, colors } = useTheme();
  return <AdminPage title="Perfil"><AppCard style={ui.stack}><AdminAvatar name={session?.name ?? ''} /><AppText variant="heading">{session?.name}</AppText><AppText selectable>{session?.email}</AppText><AppBadge label="Administrador · demonstração" status="info" /><AppText variant="caption" tone="secondary">Esta identidade é ilustrativa. Os dados institucionais e a identidade oficial ainda não estão disponíveis nesta sessão demonstrativa.</AppText></AppCard><AppCard style={ui.spread}><View style={ui.flex}><AppText variant="label">Modo escuro</AppText><AppText variant="caption" tone="secondary">Preferência deste dispositivo</AppText></View><Switch accessibilityLabel="Modo escuro" value={resolvedTheme === 'dark'} trackColor={{ false: colors.track, true: colors.primary }} thumbColor={colors.onPrimary} onValueChange={(dark) => setPreference(dark ? 'dark' : 'light')} /></AppCard><AppButton title="Terminar sessão" variant="outline" onPress={endSession} /></AdminPage>;
}
export function AdminUserDetail() {
  const { id, role } = useLocalSearchParams<{ id: string; role?: AdminRole }>();
  const { students, teachers, mode, preview } = useAdmin();
  const user = [...students.items, ...teachers.items, ...(mode === 'demo' ? preview.users : [])].find((item) => item.id === id && (!role || item.role === role));
  const resource = role === 'TEACHER' ? teachers : students;
  return <AdminPage title={user?.name ?? 'Perfil'} backTo={{ pathname: '/admin/users', params: { role: role ?? 'STUDENT' } }}>
    {!user ? resource.status === 'loading' ? <LoadingState /> : resource.status === 'error' ? <ResourceState resource={resource} />
      : <EmptyState title="Conta indisponível" description="Atualiza a lista e volta a escolher um perfil." /> : <>
        <AppCard style={ui.stack}>
          <AdminAvatar name={user.name} />
          <AppText variant="heading">{user.name}</AppText>
          <AppText selectable>{user.email}</AppText>
          <AppText tone="secondary">{user.degree || roleLabels[user.role]}</AppText>
          {user.studentNumber && <AppText>N.º {user.studentNumber}</AppText>}
          {user.curricularYear && <AppText>{user.curricularYear}.º ano</AppText>}
        </AppCard>
        {user.role === 'STUDENT' && <>
          {mode === 'demo' && <StudentAdminEditor key={user.id} user={user} />}
          <StudentSpecialty key={mode + user.id} id={user.officialId || user.id} demo={mode === 'demo' && !user.officialId} />
        </>}
      </>}
  </AdminPage>;
}

function StudentAdminEditor({ user }: { user: AdminUser }) {
  const { updatePreview } = useAdmin();
  const { projects, requests } = useTeacherPreview();
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [year, setYear] = useState(String(user.curricularYear ?? ''));
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  function save() {
    try {
      updatePreview((state) => {
        if (!state.users.some(({ id, role }) => id === user.id && role === 'STUDENT')) throw new Error('A conta já não está disponível.');
        const fields = accountFields({ name, email }, state.users, user.id);
        return { ...state, users: state.users.map((item) => item.id === user.id ? { ...item, ...fields, curricularYear: Number(year) || null } : item) };
      });
      setEditing(false);
      setError('');
      setSaved(true);
    } catch (cause) { setError(adminError(cause)); }
  }

  function remove() {
    try {
      updatePreview((state) => {
        assertAccountDeletion(user.id, state.assignments, projects, requests);
        return { ...state, users: state.users.filter(({ id }) => id !== user.id) };
      });
      router.replace({ pathname: '/admin/users', params: { role: 'STUDENT' } });
    } catch (cause) { setError(adminError(cause)); setConfirm(false); }
  }

  return <>
    {editing ? <AppCard style={ui.stack}>
      <AppInput label="Nome completo" value={name} onChangeText={setName} maxLength={120} />
      <AppInput label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <AppSelect label="Ano curricular" value={year} onChange={setYear}
        options={[{ value: '', label: 'Sem ano indicado' }, ...Array.from({ length: 5 }, (_, i) => ({ value: String(i + 1), label: (i + 1) + '.º ano' }))]} />
      <AppButton title="Guardar alterações" onPress={save} />
      <AppButton title="Cancelar edição" variant="outline" onPress={() => { setEditing(false); setError(''); }} />
    </AppCard> : <AppButton title="Editar perfil" variant="secondary" onPress={() => { setSaved(false); setEditing(true); }} />}
    <AdminNotice message={error} />
    {saved && <AdminNotice success message="Perfil guardado na demonstração." />}
    {confirm ? <ActionConfirmation title="Eliminar conta de aluno?" message="Esta ação remove a conta da demonstração." confirmLabel="Eliminar conta" onConfirm={remove} onCancel={() => setConfirm(false)} />
      : <AppButton title="Eliminar conta · demonstração" variant="outline" onPress={() => setConfirm(true)} />}
  </>;
}

function StudentSpecialty({ id, demo }: { id: string; demo: boolean }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof readStudentSpecialty>> | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (demo) return;
    let active = true;
    readStudentSpecialty(id).then((profile) => { if (active) { setResult(profile); setStatus('ready'); } }).catch((cause) => { if (active) { setError(adminError(cause)); setStatus('error'); } });
    return () => { active = false; };
  }, [demo, id, retry]);
  if (demo) return <AppCard><AppText tone="secondary">Este aluno demonstrativo não tem pontuações oficiais. Especialidade ainda não identificada.</AppText></AppCard>;
  const specialty = result && principalSpecialty(result.scores, result.unknown);
  return <>
    <AppCard style={ui.stack}>
      <AppText variant="label">Perfil de competências</AppText>
      {status === 'loading' && <LoadingState />}
      {status === 'error' && <><AdminNotice message={error} /><AppButton title="Atualizar perfil" variant="outline" size="sm"
        onPress={() => { setStatus('loading'); setRetry((value) => value + 1); }} /></>}
      {result && <>
        <AppText tone="accent">{specialty?.label ?? 'Ainda sem pontuações suficientes'}</AppText>
        {specialty?.complementary && <AppText variant="caption" tone="secondary">Complementar · {specialty.complementary}</AppText>}
        {competencies.map(({ key, title }) => {
          const value = result.scores[key];
          return <View style={ui.spread} key={key}>
            <AppText variant="caption" style={ui.flex}>{title}</AppText>
            <AppText variant="caption" tone="secondary">{value === undefined || result.unknown.includes(key) ? 'Sem dados' : `${formatGrade(value)} / 100`}</AppText>
          </View>;
        })}
      </>}
    </AppCard>
    <StudentAcademicHistory id={id} />
  </>;
}

function StudentAcademicHistory({ id }: { id: string }) {
  const [courses, setCourses] = useState<ReturnType<typeof histories> | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    void getStudentEnrollments(Number(id)).then((enrollments) => {
      if (active) setCourses(histories(enrollments, []));
    }).catch((cause) => { if (active) setError(adminError(cause)); });
    return () => { active = false; };
  }, [id, retry]);

  return <AppCard style={ui.stack}>
    <AppText variant="label">Histórico académico</AppText>
    {!courses && !error && <LoadingState />}
    {!!error && <><AdminNotice message={error} /><AppButton title="Atualizar histórico" variant="outline" size="sm"
      onPress={() => { setError(''); setRetry((value) => value + 1); }} /></>}
    {courses?.length === 0 && <AppText tone="secondary">Sem registos académicos.</AppText>}
    {courses?.map((course) => <View key={course.code} style={ui.copy}>
      <AppText variant="label">{course.name}</AppText>
      {course.attempts.map(({ id, academicYearLabel, attempt, grade }) => <AppText key={id} variant="caption" tone="secondary">
        {academicYearLabel} · {attempt}.ª tentativa · {grade === null ? 'Sem nota' : `${formatGrade(grade)} / 20`}
      </AppText>)}
    </View>)}
  </AppCard>;
}
