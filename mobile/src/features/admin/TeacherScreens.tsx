import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { adminError } from './adminApi';
import { searchUsers, type AdminUser } from './adminModel';
import { useAdmin } from './AdminProvider';
import { AdminAvatar, AdminNotice, AdminPage, adminStyles as ui, ResourceState } from './AdminUI';
import { addSelectedUnit, assignmentDraft, buildAssignments, removeSelectedUnit, teacherFields, teacherUnitCount, type AssignmentDraft } from './teacherModel';

export function TeacherList({ query }: { query: string }) {
  const { teachers, units, mode, preview } = useAdmin();
  const router = useRouter();
  const [unitId, setUnitId] = useState('all');
  const users = searchUsers(teachers.items, 'TEACHER', query).filter((teacher) => mode !== 'demo' || unitId === 'all' || preview.assignments.some((assignment) => assignment.teacherId === teacher.id && assignment.unitId === unitId));
  return <><AppButton title="Adicionar professor" onPress={() => router.push('/admin/teacher/edit')} /><AppSelect label="Filtrar por cadeira lecionada" value={mode === 'demo' ? unitId : 'all'} onChange={setUnitId} disabled={mode !== 'demo'} options={[{ value: 'all', label: mode === 'demo' ? 'Todas as cadeiras' : 'Associações ainda indisponíveis' }, ...units.items.map((unit) => ({ value: unit.id, label: unit.name }))]} />
    <ResourceState resource={teachers} empty="Sem professores"><AppText variant="caption" tone="secondary">{users.length} resultados</AppText>{users.length ? users.map((teacher) => <AppCard key={teacher.id} style={ui.stack}><View style={ui.row}><AdminAvatar name={teacher.name} /><View style={ui.flex}><AppText variant="heading">{teacher.name}</AppText><AppText variant="caption" tone="secondary">{teacher.email}</AppText></View></View><AppText variant="caption" tone="secondary">{mode === 'demo' ? `Cadeiras que leciona — ${teacherUnitCount(preview.assignments, teacher.id)} · demonstração` : 'Número de cadeiras associadas indisponível.'}</AppText><AppText variant="caption" tone="secondary">Estado da conta: não disponibilizado.</AppText><AppButton title="Ver professor" size="sm" variant="secondary" onPress={() => router.push({ pathname: '/admin/teacher/[id]', params: { id: teacher.id } })} /></AppCard>) : <EmptyState title="Sem resultados" description="Experimenta outro nome, email ou cadeira." />}</ResourceState>
  </>;
}
export function AdminTeacherDetail() {
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();
  const { teachers, units, mode, preview } = useAdmin();
  const router = useRouter();
  const teacher = teachers.items.find((item) => item.id === id);
  const assignments = preview.assignments.filter((item) => item.teacherId === id);
  return <AdminPage title={teacher?.name ?? 'Professor'} backTo={{ pathname: '/admin/users', params: { role: 'TEACHER' } }}><ResourceState resource={teachers} empty="Professor indisponível">{teacher ? <>
    {saved === 'demo' && mode === 'demo' && <AdminNotice success message="Professor guardado apenas na demonstração desta sessão." />}
    <AppCard style={ui.stack}><AdminAvatar name={teacher.name} /><AppText variant="heading">{teacher.name}</AppText><AppText selectable>{teacher.email}</AppText><AppText variant="caption" tone="secondary">Professor · estado da conta não disponível.</AppText></AppCard>
    <AppCard style={ui.stack}><AppText variant="heading">Cadeiras que leciona{mode === 'demo' ? ` — ${teacherUnitCount(assignments, id)}` : ''}</AppText>{mode === 'api' ? <AppText tone="secondary">As cadeiras oficialmente associadas a este professor ainda não estão disponíveis.</AppText> : assignments.length ? assignments.map((assignment) => <View key={`${assignment.unitId}-${assignment.academicYear}`} style={ui.copy}><AppText variant="label">{units.items.find((unit) => unit.id === assignment.unitId)?.name ?? 'Cadeira indisponível'}</AppText><AppText variant="caption" tone="secondary">{assignment.academicYear} · associação demonstrativa</AppText></View>) : <AppText tone="secondary">Sem cadeiras associadas neste preview.</AppText>}</AppCard>
    <AppButton title={mode === 'demo' ? 'Editar professor · demo' : 'Preparar edição'} variant="secondary" onPress={() => router.push({ pathname: '/admin/teacher/edit', params: { id } })} /><AdminNotice message="Desativar ou eliminar contas não está disponível. As alterações oficiais e associações ainda não estão disponíveis." />
  </> : <EmptyState title="Professor não encontrado" description="Este professor já não está na lista. Atualiza os dados e volta a escolher." />}</ResourceState></AdminPage>;
}
export function AdminTeacherEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { teachers, mode } = useAdmin();
  const initial = teachers.items.find((teacher) => teacher.id === id);
  return <AdminPage title={id ? 'Editar professor' : 'Adicionar professor'} backTo={{ pathname: '/admin/users', params: { role: 'TEACHER' } }}>{id && !initial ? <ResourceState resource={teachers}><EmptyState title="Professor indisponível" description="O professor pode já não existir. Volta à lista para atualizar." /></ResourceState> : <TeacherForm key={`${mode}-${id ?? 'new'}`} initial={initial} />}</AdminPage>;
}
function TeacherForm({ initial }: { initial?: AdminUser }) {
  const { mode, preview, units, updatePreview } = useAdmin();
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [draft, setDraft] = useState<AssignmentDraft>(() => mode === 'demo' && initial ? assignmentDraft(preview.assignments, initial.id) : {});
  const [yearOptions] = useState(() => { const year = new Date().getFullYear(); return [...new Set([`${year - 1}/${year}`, `${year}/${year + 1}`, `${year + 1}/${year + 2}`, ...Object.keys(draft)])].sort().map((value) => ({ value, label: value })); });
  const [academicYear, setAcademicYear] = useState(() => Object.keys(draft).sort()[0] ?? '');
  const [pending, setPending] = useState('');
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const selected = draft[academicYear] ?? [];
  function changeSelection(next: string[]) { setDraft((current) => ({ ...current, [academicYear]: next })); setReview(false); setError(''); }
  function add() { try { changeSelection(addSelectedUnit(selected, pending, units.items)); setPending(''); } catch (cause) { setError(adminError(cause, 'teacher')); } }
  function validate() { const fields = teacherFields({ name, email }, mode === 'demo' ? preview.users : [], mode === 'demo' ? initial?.id : undefined); buildAssignments(initial?.id ?? 'draft', draft, units.items); return fields; }
  function prepare() { try { validate(); setError(''); setReview(true); } catch (cause) { setError(adminError(cause, 'teacher')); } }
  function save() {
    if (mode !== 'demo' || saving.current) return;
    saving.current = true;
    try {
      const id = initial?.id ?? `demo-teacher-${Date.now()}`;
      updatePreview((state) => { const fields = teacherFields({ name, email }, state.users, initial?.id); const assignments = buildAssignments(id, draft, state.units); const teacher: AdminUser = { id, ...fields, role: 'TEACHER' }; return { ...state, users: [...state.users.filter((user) => user.id !== id), teacher], assignments: [...state.assignments.filter((item) => item.teacherId !== id), ...assignments] }; });
      router.replace({ pathname: '/admin/teacher/[id]', params: { id, saved: 'demo' } });
    } catch (cause) { saving.current = false; setError(adminError(cause, 'teacher')); }
  }
  return <><AppInput label="Nome completo" value={name} onChangeText={(text) => { setName(text); setReview(false); }} maxLength={120} autoCapitalize="words" /><AppInput label="Email institucional" value={email} onChangeText={(text) => { setEmail(text); setReview(false); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
    <AppCard style={ui.stack}><AppText variant="heading">Cadeiras que leciona — {selected.length}</AppText><AppText variant="caption" tone="secondary">Seleção por ano letivo. Uma cadeira pode ter vários professores. A associação oficial ainda não está disponível.</AppText><AppSelect label="Ano letivo da associação" value={academicYear} options={yearOptions} onChange={(year) => { setAcademicYear(year); setPending(''); setReview(false); }} />
      <ResourceState resource={units} empty="Sem cadeiras para associar"><AppSelect label="Escolher cadeira" value={pending} onChange={setPending} disabled={!academicYear} options={units.items.filter((unit) => !selected.includes(unit.id)).map((unit) => ({ value: unit.id, label: `${unit.code} · ${unit.name}` }))} /><AppButton title="Adicionar" size="sm" variant="secondary" disabled={!pending || !academicYear} onPress={add} /></ResourceState>
      {selected.map((id) => <View key={id} style={ui.stack}><AppText variant="label">{units.items.find((unit) => unit.id === id)?.name ?? 'Cadeira indisponível'}</AppText><AppButton title="Remover cadeira" accessibilityLabel={`Remover ${units.items.find((unit) => unit.id === id)?.name ?? 'cadeira'}`} size="sm" variant="outline" onPress={() => changeSelection(removeSelectedUnit(selected, id))} /></View>)}
      {!!Object.values(draft).flat().length && <AppText variant="caption" tone="secondary">Total no rascunho: {new Set(Object.values(draft).flat()).size} cadeiras distintas em {Object.values(draft).filter((ids) => ids.length).length} anos letivos.</AppText>}
    </AppCard>
    <AdminNotice message={error} />{mode === 'api' && <AdminNotice message="A criação e edição de professores e as associações a cadeiras ainda não estão disponíveis no servidor. Os dados preparados aqui não serão guardados." />}
    <AppButton title="Rever dados" variant="secondary" onPress={prepare} />{review && <AppCard style={ui.stack}><AppText variant="heading">Rever professor</AppText><AppText>{name.trim()}</AppText><AppText>{email.trim().toLowerCase()}</AppText>{Object.entries(draft).filter(([, ids]) => ids.length).map(([year, ids]) => <View key={year} style={ui.copy}><AppText variant="label">{year} — {ids.length} cadeiras</AppText>{ids.map((id) => <AppText key={id} variant="caption">{units.items.find((unit) => unit.id === id)?.name}</AppText>)}</View>)}<AppText variant="caption" tone="secondary">{mode === 'demo' ? 'Guardar afeta apenas os dados fictícios desta sessão.' : 'Gravação no servidor indisponível.'}</AppText><AppButton title={mode === 'demo' ? 'Guardar na demonstração' : 'Guardar indisponível'} disabled={mode !== 'demo'} onPress={save} /><AppButton title="Continuar a editar" variant="outline" onPress={() => setReview(false)} /></AppCard>}
  </>;
}
