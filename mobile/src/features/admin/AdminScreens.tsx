import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppBadge } from '@/components/AppBadge';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { useTheme } from '@/theme/ThemeProvider';
import { adminError, readStudentSpecialty } from './adminApi';
import { principalSpecialty, roleLabels, searchUsers, type AdminRole, type AdminResource, type AdminUser } from './adminModel';
import { useAdmin } from './AdminProvider';
import { useAdminSession } from './AdminSession';
import { AdminAvatar, AdminMetric, AdminNotice, AdminPage, adminStyles as ui, ResourceState } from './AdminUI';

export function AdminHome() {
  const { students, teachers, units } = useAdmin();
  const router = useRouter();
  const count = (resource: AdminResource<unknown>) => resource.status === 'ready' ? resource.items.length : null;
  return <AdminPage title="Olá, Administrador">
    <View style={ui.wrap}><AdminMetric label="Alunos" value={count(students)} /><AdminMetric label="Professores" value={count(teachers)} /><AdminMetric label="Cadeiras" value={count(units)} /><AdminMetric label="Validações pendentes" value={null} /></View>
    <AppText variant="caption" tone="secondary">Validação de contas aguarda contrato do backend.</AppText>
    <AppCard style={ui.stack}><AppText variant="heading">Organiza a estrutura académica.</AppText><AppText tone="secondary">Utilizadores e cadeiras, num só espaço.</AppText><AppButton title="Adicionar professor" variant="secondary" onPress={() => router.push({ pathname: '/admin/users', params: { role: 'TEACHER' } })} /><AppButton title="Gerir utilizadores" onPress={() => router.push('/admin/users')} /><AppButton title="Criar cadeira" variant="secondary" onPress={() => router.push('/admin/courses')} /><AppButton title="Consultar cadeiras" variant="outline" onPress={() => router.push('/admin/courses')} /></AppCard>
    {[students, teachers, units].some((resource) => resource.status === 'loading') && <LoadingState message="A atualizar indicadores…" />}
    {[students, teachers, units].some((resource) => resource.status === 'error') && <AdminNotice message="Alguns indicadores estão indisponíveis. Abre a respetiva lista para ver o erro e tentar novamente." />}
  </AdminPage>;
}
export function AdminUsers() {
  const { role: initialRole } = useLocalSearchParams<{ role?: AdminRole }>();
  const { students, teachers, mode, preview } = useAdmin();
  const router = useRouter();
  const [chosenRole, setChosenRole] = useState<AdminRole>('STUDENT');
  const role = initialRole === 'TEACHER' ? 'TEACHER' : chosenRole;
  const [query, setQuery] = useState('');
  const resource: AdminResource<AdminUser> = role === 'STUDENT' ? students : role === 'TEACHER' ? teachers : mode === 'demo' ? { status: 'ready', items: preview.users.filter((user) => user.role === 'ADMIN') } : { status: 'unsupported', items: [] };
  const users = searchUsers(resource.items, role, query);
  return <AdminPage title="Utilizadores">
    <AppSelect label="Perfil" value={role} options={Object.entries(roleLabels).map(([value, label]) => ({ value, label }))} onChange={(value) => { router.setParams({ role: undefined }); setChosenRole(value as AdminRole); setQuery(''); }} />
    <AppInput label="Pesquisar por nome ou email" value={query} onChangeText={setQuery} autoCorrect={false} />
    {role === 'TEACHER' && <AdminNotice message="A criação e edição de professores aguardam o contrato da issue #52." />}
    <ResourceState resource={resource} empty="Sem utilizadores"><AppText variant="caption" tone="secondary">{users.length} resultados</AppText>{users.length ? users.map((user) => <AppCard key={user.id} style={ui.stack}><View style={ui.row}><AdminAvatar name={user.name} /><View style={ui.flex}><AppText variant="label">{user.name}</AppText><AppText variant="caption" tone="secondary">{user.email}</AppText></View></View><AppButton title="Ver perfil" variant="secondary" size="sm" onPress={() => router.push({ pathname: '/admin/user/[id]', params: { id: user.id, role: user.role } })} /></AppCard>) : <EmptyState title="Sem resultados" description="Experimenta outro nome ou email." />}</ResourceState>
  </AdminPage>;
}
export function AdminCourses() {
  const { units } = useAdmin();
  return <AdminPage title="Cadeiras"><AdminNotice message="Gestão de cadeiras preparada na issue mobile #56, associada a #51." /><ResourceState resource={units} empty="Sem cadeiras">{units.items.map((unit) => <AppCard key={unit.id} style={ui.copy}><AppText variant="heading">{unit.name}</AppText><AppText tone="secondary">{unit.code} · {unit.curricularYear}.º ano · {unit.semester}.º semestre</AppText></AppCard>)}</ResourceState></AdminPage>;
}
export function AdminProfile() {
  const { session, endSession } = useAdminSession();
  const { resolvedTheme, setPreference, colors } = useTheme();
  return <AdminPage title="Perfil"><AppCard style={ui.stack}><AdminAvatar name={session?.name ?? ''} /><AppText variant="heading">{session?.name}</AppText><AppText selectable>{session?.email}</AppText><AppBadge label="Administrador · demonstração" status="info" /><AppText variant="caption" tone="secondary">Esta identidade é ilustrativa. Dados institucionais e identidade oficial aguardam autenticação e suporte ADMIN no backend.</AppText></AppCard><AppCard style={ui.spread}><View style={ui.flex}><AppText variant="label">Modo escuro</AppText><AppText variant="caption" tone="secondary">Preferência deste dispositivo</AppText></View><Switch accessibilityLabel="Modo escuro" value={resolvedTheme === 'dark'} trackColor={{ false: colors.track, true: colors.primary }} thumbColor={colors.onPrimary} onValueChange={(dark) => setPreference(dark ? 'dark' : 'light')} /></AppCard><AppButton title="Terminar sessão" variant="outline" onPress={endSession} /></AdminPage>;
}
export function AdminUserDetail() {
  const { id, role } = useLocalSearchParams<{ id: string; role?: AdminRole }>();
  const { students, teachers, mode, preview } = useAdmin();
  const user = [...students.items, ...teachers.items, ...(mode === 'demo' ? preview.users : [])].find((item) => item.id === id && (!role || item.role === role));
  const resource = role === 'TEACHER' ? teachers : students;
  return <AdminPage title={user?.name ?? 'Perfil'} backTo="/admin/users">{!user ? resource.status === 'loading' ? <LoadingState /> : <EmptyState title="Utilizador indisponível" description="Atualiza a lista e volta a escolher um perfil." /> : <><AppCard style={ui.stack}><AdminAvatar name={user.name} /><AppText variant="heading">{user.name}</AppText><AppText selectable>{user.email}</AppText><AppText tone="secondary">{roleLabels[user.role]}</AppText>{user.studentNumber && <AppText>N.º {user.studentNumber}</AppText>}{user.curricularYear && <AppText>{user.curricularYear}.º ano</AppText>}</AppCard>{user.role === 'STUDENT' && <StudentSpecialty key={`${mode}-${user.id}`} id={user.id} demo={mode === 'demo'} />}<AdminNotice message="Alterar papéis, desativar e eliminar contas não está disponível no contrato atual." /></>}</AdminPage>;
}
function StudentSpecialty({ id, demo }: { id: string; demo: boolean }) {
  const [result, setResult] = useState<{ label: string; tied: boolean } | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (demo) return;
    let active = true;
    readStudentSpecialty(id).then(({ scores, unknown }) => { if (active) { setResult(principalSpecialty(scores, unknown)); setStatus('ready'); } }).catch((cause) => { if (active) { setError(adminError(cause)); setStatus('error'); } });
    return () => { active = false; };
  }, [demo, id, retry]);
  if (demo) return <AppCard><AppText tone="secondary">Este aluno demonstrativo não tem pontuações oficiais. Especialidade ainda não identificada.</AppText></AppCard>;
  return <AppCard style={ui.stack}><AppText variant="label">Especialidade principal</AppText>{status === 'loading' ? <LoadingState /> : status === 'error' ? <><AdminNotice message={error} /><AppButton title="Tentar novamente" variant="outline" size="sm" onPress={() => { setStatus('loading'); setRetry(retry + 1); }} /></> : <><AppText tone="accent">{result?.label ?? 'Ainda sem pontuações suficientes'}</AppText>{result?.tied && <AppText variant="caption" tone="secondary">Pontuações empatadas; a ordem das seis competências desempata a apresentação, sem indicar superioridade.</AppText>}</>}</AppCard>;
}
