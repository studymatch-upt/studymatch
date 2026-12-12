import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionConfirmation } from '@/components/ActionConfirmation';
import { useTeacherPreview } from '@/features/management/TeacherPreviewProvider';
import { listOfficialProjects } from '@/features/management/projectApi';
import { fatimaId } from '@/features/management/rolePreview';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { adminError } from './adminApi';
import { searchUsers, type AdminUser } from './adminModel';
import { useAdmin } from './AdminProvider';
import { AdminAvatar, AdminGrid, AdminTile, AdminNotice, AdminPage, adminStyles as ui, ResourceState } from './AdminUI';
import { assertAccountDeletion } from './demoDependencies';
import { addSelectedUnit, assignmentDraft, buildAssignments, removeSelectedUnit, teacherFields, teacherUnitCount, type AssignmentDraft } from './teacherModel';

export function TeacherList({ query }: { query: string }) {
  const { teachers, units, mode, preview } = useAdmin();
  const router = useRouter();
  const [unitId, setUnitId] = useState('all');
  const users = searchUsers(teachers.items, 'TEACHER', query).filter((teacher) => mode !== 'demo' || unitId === 'all' || preview.assignments.some((assignment) => assignment.teacherId === teacher.id && assignment.unitId === unitId));
  return <>
    {mode === 'demo' && <AppSelect label="Filtrar por cadeira lecionada" value={unitId} onChange={setUnitId}
      options={[{ value: 'all', label: 'Todas as cadeiras' }, ...units.items.map((unit) => ({ value: unit.id, label: unit.name }))]} />}
    <AdminGrid>
      {mode === 'demo' && <AdminTile name="Novo professor" create onPress={() => router.push('/admin/teacher/edit')} />}
      {users.map((teacher) => {
        const unit = preview.assignments.find(({ teacherId }) => teacherId === teacher.id);
        return <AdminTile key={teacher.id} name={teacher.name}
          subtitle={units.items.find(({ id }) => id === unit?.unitId)?.name || teacher.degree || teacher.email} action="Editar perfil"
          onPress={() => router.push(mode === 'demo'
            ? { pathname: '/admin/teacher/edit', params: { id: teacher.id } }
            : { pathname: '/admin/teacher/[id]', params: { id: teacher.id } })} />;
      })}
    </AdminGrid>
    {teachers.status !== 'ready' && <ResourceState resource={teachers} />}
    {teachers.status === 'ready' && !users.length && <EmptyState title="Sem professores" description="Experimenta outro nome, email ou cadeira." />}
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
    <AppButton title={mode === 'demo' ? 'Editar perfil' : 'Preparar edição'} variant="secondary" onPress={() => router.push({ pathname: '/admin/teacher/edit', params: { id } })} />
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
  const { projects, requests } = useTeacherPreview();
  const [removing, setRemoving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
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
  const availableUnits = units.items.filter((unit) => !selected.includes(unit.id));
  function changeSelection(next: string[]) { setDraft((current) => ({ ...current, [academicYear]: next })); setReview(false); setError(''); }
  function add() { try { changeSelection(addSelectedUnit(selected, pending, units.items)); setPending(''); } catch (cause) { setError(adminError(cause, 'teacher')); } }
  function validate() { const fields = teacherFields({ name, email }, mode === 'demo' ? preview.users : [], mode === 'demo' ? initial?.id : undefined); buildAssignments(initial?.id ?? 'draft', draft, units.items); return fields; }
  function prepare() { try { validate(); setError(''); setReview(true); } catch (cause) { setError(adminError(cause, 'teacher')); } }
  function save() {
    if (mode !== 'demo' || saving.current) return;
    saving.current = true;
    try {
      const id = initial?.id ?? `demo-teacher-${Date.now()}`;
      updatePreview((state) => { const fields = teacherFields({ name, email }, state.users, initial?.id); const assignments = buildAssignments(id, draft, state.units);
        const required = new Set(projects.filter(({ teacherId }) => teacherId === id).map(({ unitId }) => unitId).filter(Boolean));
        if (id === fatimaId) required.add('demo-qs');
        if ([...required].some((unitId) => !assignments.some((assignment) => assignment.unitId === unitId))) {
          throw new Error('Uma das cadeiras removidas está associada a um projeto.');
        }
        const teacher: AdminUser = { ...initial, id, ...fields, role: 'TEACHER' }; return { ...state, users: [...state.users.filter((user) => user.id !== id), teacher], assignments: [...state.assignments.filter((item) => item.teacherId !== id), ...assignments] }; });
      router.replace({ pathname: '/admin/teacher/[id]', params: { id, saved: 'demo' } });
    } catch (cause) { saving.current = false; setError(adminError(cause, 'teacher')); }
  }
  async function remove() {
    if (!initial || mode !== 'demo' || saving.current) return;
    saving.current = true;
    setRemoving(true);
    try {
      assertAccountDeletion(initial.id, preview.assignments, projects, requests);
      if (initial.id === fatimaId || initial.officialId && (await listOfficialProjects(initial.officialId)).length) {
        throw new Error('Esta conta está associada a projetos do servidor.');
      }
      updatePreview((state) => {
        assertAccountDeletion(initial.id, state.assignments, projects, requests);
        return { ...state, users: state.users.filter(({ id }) => id !== initial.id) };
      });
      router.replace({ pathname: '/admin/users', params: { role: 'TEACHER' } });
    } catch (cause) { setError(adminError(cause)); setConfirmDelete(false); }
    finally { saving.current = false; setRemoving(false); }
  }
  return <>{initial && <AdminAvatar name={initial.name} />}<AppInput label="Nome completo" value={name} onChangeText={(text) => { setName(text); setReview(false); }} maxLength={120} autoCapitalize="words" /><AppInput label="Email institucional" value={email} onChangeText={(text) => { setEmail(text); setReview(false); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
    <AppCard style={ui.stack}><AppText variant="heading">Cadeiras que leciona — {selected.length}</AppText><AppText variant="caption" tone="secondary">Escolhe o ano letivo e adiciona uma cadeira de cada vez.</AppText><AppSelect label="Ano letivo da associação" value={academicYear} options={yearOptions} onChange={(year) => { setAcademicYear(year); setPending(''); setReview(false); }} />
      <ResourceState resource={units} empty="Sem cadeiras para associar"><AppSelect label="Escolher cadeira" value={pending} onChange={setPending} disabled={!academicYear || !availableUnits.length} options={availableUnits.map((unit) => ({ value: unit.id, label: `${unit.code} · ${unit.name}` }))} /><AppButton title="Adicionar" size="sm" variant="secondary" disabled={!pending || !academicYear} onPress={add} /></ResourceState>
      {selected.map((id) => <View key={id} style={ui.spread}><AppText variant="label" style={ui.flex}>{units.items.find((unit) => unit.id === id)?.name ?? 'Cadeira indisponível'}</AppText><AppButton title="Remover" accessibilityLabel={`Remover ${units.items.find((unit) => unit.id === id)?.name ?? 'cadeira'}`} size="sm" variant="outline" onPress={() => changeSelection(removeSelectedUnit(selected, id))} /></View>)}
      {!!Object.values(draft).flat().length && <AppText variant="caption" tone="secondary">Total no rascunho: {new Set(Object.values(draft).flat()).size} cadeiras distintas em {Object.values(draft).filter((ids) => ids.length).length} anos letivos.</AppText>}
    </AppCard>
    <AdminNotice message={error} />{mode === 'api' && <AdminNotice message="A criação e edição de professores e as associações a cadeiras ainda não estão disponíveis no servidor. Os dados preparados aqui não serão guardados." />}
    <AppButton title="Rever dados" variant="secondary" onPress={prepare} />{review && <AppCard style={ui.stack}><AppText variant="heading">Rever professor</AppText><AppText>{name.trim()}</AppText><AppText>{email.trim().toLowerCase()}</AppText>{Object.entries(draft).filter(([, ids]) => ids.length).map(([year, ids]) => <View key={year} style={ui.copy}><AppText variant="label">{year} — {ids.length} cadeiras</AppText>{ids.map((id) => <AppText key={id} variant="caption">{units.items.find((unit) => unit.id === id)?.name}</AppText>)}</View>)}<AppText variant="caption" tone="secondary">{mode === 'demo' ? 'Guardar afeta apenas os dados fictícios desta sessão.' : 'Gravação no servidor indisponível.'}</AppText><AppButton title={mode === 'demo' ? initial ? 'Guardar alterações' : 'Guardar professor' : 'Guardar indisponível'} disabled={mode !== 'demo'} onPress={save} /><AppButton title="Continuar a editar" variant="outline" onPress={() => setReview(false)} /></AppCard>}
    {mode === 'demo' && initial && (confirmDelete
      ? <ActionConfirmation title="Eliminar conta de professor?" confirmLabel={removing ? 'A verificar…' : 'Eliminar conta'}
          message="Esta ação remove a conta da demonstração." onConfirm={() => void remove()} onCancel={() => { if (!removing) setConfirmDelete(false); }} />
      : <AppButton title="Eliminar conta · demonstração" variant="outline" onPress={() => { setError(''); setConfirmDelete(true); }} />)}
  </>;
}
