import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppBadge } from '@/components/AppBadge';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { competencies } from '@/features/student/questionnaire';
import { adminError } from './adminApi';
import { capabilities, type AdminCourseUnit } from './adminModel';
import { useAdmin } from './AdminProvider';
import { AdminNotice, AdminPage, adminStyles as ui, ResourceState } from './AdminUI';
import { createAdminCourseUnit } from './courseApi';
import { assertPreviewDeletion, coursePayload, filterCourses, validateUniqueCourse, type CourseFields } from './courseModel';

const years = Array.from({ length: 5 }, (_, index) => ({ value: String(index + 1), label: `${index + 1}.º ano` }));
const semesters = [{ value: '1', label: '1.º semestre' }, { value: '2', label: '2.º semestre' }];
export function AdminCourses() {
  const { units } = useAdmin();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('all');
  const [semester, setSemester] = useState('all');
  const selected = filterCourses(units.items, query, year, semester);
  return <AdminPage title="Cadeiras">
    <AppButton title="Criar cadeira" onPress={() => router.push('/admin/course/edit')} />
    <AppInput label="Pesquisar por nome ou código" value={query} onChangeText={setQuery} autoCorrect={false} />
    <View style={[ui.wrap, { alignItems: 'flex-start' }]}>
      <View style={{ flexGrow: 1, flexBasis: 140 }}><AppSelect label="Ano curricular" value={year} onChange={setYear} options={[{ value: 'all', label: 'Todos os anos' }, ...years]} /></View>
      <View style={{ flexGrow: 1, flexBasis: 140 }}><AppSelect label="Semestre" value={semester} onChange={setSemester} options={[{ value: 'all', label: 'Todos os semestres' }, ...semesters]} /></View>
    </View>
    <ResourceState resource={units} empty="Sem cadeiras">
      {selected.length ? selected.map((unit) => <AppCard key={unit.id} style={ui.stack}>
        <View style={ui.copy}>
          <AppText variant="caption" tone="accent">{unit.code}</AppText>
          <AppText variant="heading">{unit.name}</AppText>
          <AppText variant="caption" tone="secondary">{unit.curricularYear}.º ano · {unit.semester}.º semestre</AppText>
        </View>
        <AppButton title="Ver detalhes" variant="secondary" size="sm" onPress={() => router.push({ pathname: '/admin/course/[id]', params: { id: unit.id } })} />
      </AppCard>) : <EmptyState title="Sem resultados" description="Experimenta outro nome, código, ano ou semestre." />}
    </ResourceState>
  </AdminPage>;
}
function AssociatedTeachers({ unitId }: { unitId: string }) {
  const { mode, preview } = useAdmin();
  const assignments = preview.assignments.filter((assignment) => assignment.unitId === unitId);
  return <AppText variant="caption" tone="secondary">{mode === 'api' ? 'Associações a professores ainda não disponíveis.' : assignments.length ? assignments.map((assignment) => `${preview.users.find((user) => user.id === assignment.teacherId)?.name ?? 'Professor'} · ${assignment.academicYear}`).join('\n') : 'Sem professores associados neste preview.'}</AppText>;
}
export function AdminCourseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { units, mode } = useAdmin();
  const unit = units.items.find((item) => item.id === id);
  return <AdminPage title={unit?.name ?? 'Detalhe da cadeira'} backTo="/admin/courses"><ResourceState resource={units} empty="Cadeira indisponível">{unit ? <CourseDetail key={`${mode}-${id}`} unit={unit} /> : <EmptyState title="Cadeira não encontrada" description="A cadeira pode ter sido eliminada. Volta à lista para atualizar." />}</ResourceState></AdminPage>;
}
function CourseDetail({ unit }: { unit: AdminCourseUnit }) {
  const { mode, updatePreview } = useAdmin();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  function remove() {
    if (mode !== 'demo') return;
    try { assertPreviewDeletion(unit); updatePreview((state) => ({ ...state, units: state.units.filter((item) => item.id !== unit.id), assignments: state.assignments.filter((item) => item.unitId !== unit.id) })); router.replace('/admin/courses'); }
    catch (cause) { setError(adminError(cause, 'delete')); setConfirm(false); }
  }
  return <><AppCard style={ui.stack}><AppBadge label={unit.code} status="info" /><AppText>{unit.curricularYear}.º ano · {unit.semester}.º semestre</AppText><AppText variant="caption" tone="secondary">Curso ainda não disponível.</AppText><AssociatedTeachers unitId={unit.id} />{unit.hasAcademicRecords && <AppText variant="caption" tone="secondary">Exemplo com registos académicos associados.</AppText>}</AppCard>
    <AppCard style={ui.stack}><AppText variant="heading">Pesos académicos</AppText>{competencies.map(({ key, title }) => <View key={key} style={ui.spread}><AppText style={ui.flex} variant="label">{title}</AppText><AppText tone="accent">{unit.competencyWeights[key] === undefined ? 'Não associada' : String(unit.competencyWeights[key]).replace('.', ',')}</AppText></View>)}<AppText variant="caption" tone="secondary">Cada peso é superior a 0 e no máximo 1. Não é obrigatório somar 1. Não são os pesos percentuais de um projeto.</AppText></AppCard>
    <AppButton title={mode === 'demo' ? 'Editar cadeira · demo' : 'Preparar edição'} variant="secondary" onPress={() => router.push({ pathname: '/admin/course/edit', params: { id: unit.id } })} />
    <AdminNotice message={error} />{mode === 'api' && <AdminNotice message="A edição e a eliminação ainda não estão disponíveis no servidor. Podes explorá-las com dados demonstrativos." />}
    {confirm ? <AppCard style={ui.stack}><AppText variant="heading">Eliminar {unit.name}?</AppText><AppText tone="secondary">Esta ação pode afetar dados académicos associados. Neste preview, só os dados fictícios da sessão são alterados.</AppText><AppButton title="Cancelar" variant="outline" onPress={() => setConfirm(false)} /><AppButton title="Eliminar cadeira · demo" disabled={mode !== 'demo'} onPress={remove} /></AppCard> : <AppButton title={mode === 'demo' ? 'Eliminar cadeira · demo' : 'Eliminação indisponível'} variant="outline" disabled={mode !== 'demo' && !capabilities.courseDelete} onPress={() => setConfirm(true)} />}
  </>;
}
export function AdminCourseEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { units, mode } = useAdmin();
  const initial = units.items.find((unit) => unit.id === id);
  return <AdminPage title={id ? 'Editar cadeira' : 'Criar cadeira'} backTo="/admin/courses">{id && !initial ? <ResourceState resource={units}><EmptyState title="Cadeira indisponível" description="Volta à lista para atualizar os dados." /></ResourceState> : <CourseForm key={`${mode}-${id ?? 'new'}`} initial={initial} />}</AdminPage>;
}
function CourseForm({ initial }: { initial?: AdminCourseUnit }) {
  const { mode, units, updatePreview, reload } = useAdmin();
  const router = useRouter();
  const [fields, setFields] = useState<CourseFields>(() => ({ code: initial?.code ?? '', name: initial?.name ?? '', curricularYear: String(initial?.curricularYear ?? 1), semester: String(initial?.semester ?? 1), weights: Object.fromEntries(competencies.map(({ key }) => [key, initial?.competencyWeights[key] === undefined ? '' : String(initial.competencyWeights[key]).replace('.', ',')])) }));
  const [review, setReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const sending = useRef(false);
  const canSave = mode === 'demo' || !initial && capabilities.courseCreate;
  function patch(change: Partial<CourseFields>) { setFields((current) => ({ ...current, ...change })); setReview(false); setError(''); setSuccess(''); }
  function prepare() { try { const payload = coursePayload(fields); validateUniqueCourse(units.items, payload, initial?.id); setReview(true); setError(''); } catch (cause) { setError(adminError(cause, 'course')); } }
  async function save() {
    if (sending.current || !canSave) return;
    sending.current = true; setSaving(true); setError('');
    try {
      const payload = coursePayload(fields);
      if (mode === 'demo') {
        updatePreview((state) => { validateUniqueCourse(state.units, payload, initial?.id); const next: AdminCourseUnit = { ...initial, ...payload, id: initial?.id ?? `demo-course-${Date.now()}` }; return { ...state, units: [...state.units.filter((item) => item.id !== next.id), next] }; });
        router.replace('/admin/courses');
      } else {
        await createAdminCourseUnit(fields); reload(); setReview(false); setSuccess('Cadeira criada no servidor. Volta à lista para consultar os dados atualizados.');
      }
    } catch (cause) { setError(adminError(cause, 'course')); }
    finally { sending.current = false; setSaving(false); }
  }
  return <><AppInput label="Nome" value={fields.name} maxLength={120} onChangeText={(name) => patch({ name })} editable={!saving} /><AppInput label="Código" value={fields.code} maxLength={20} autoCapitalize="characters" onChangeText={(code) => patch({ code })} editable={!saving && !initial} hint={initial ? 'Código preservado durante a edição.' : 'Só letras e algarismos.'} /><AppSelect label="Ano curricular" value={fields.curricularYear} onChange={(curricularYear) => patch({ curricularYear })} options={years} disabled={saving} /><AppSelect label="Semestre" value={fields.semester} onChange={(semester) => patch({ semester })} options={semesters} disabled={saving} />
    <AppCard style={ui.stack}><AppText variant="heading">Pesos de competências</AppText><AppText variant="caption" tone="secondary">Valores superiores a 0 e até 1, por exemplo 0,7. Deixa vazio para não associar uma competência. Não é obrigatório somar 1.</AppText>{competencies.map(({ key, title }) => <AppInput key={key} label={title} value={fields.weights[key]} onChangeText={(text) => patch({ weights: { ...fields.weights, [key]: text } })} keyboardType="decimal-pad" maxLength={8} editable={!saving} />)}</AppCard>
    <AdminNotice message={error} /><AdminNotice success message={success} />{!canSave && <AdminNotice message="Podes preparar a edição, mas ainda não é possível guardar estas alterações no servidor." />}
    <AppButton title="Rever dados" variant="secondary" disabled={saving} onPress={prepare} />{review && <AppCard style={ui.stack}><AppText variant="heading">{mode === 'demo' ? 'Confirmar alteração demonstrativa?' : 'Criar cadeira no servidor?'}</AppText><AppText>{fields.code.trim().toUpperCase()} · {fields.name.trim()}</AppText><AppText variant="caption">{fields.curricularYear}.º ano · {fields.semester}.º semestre</AppText>{Object.entries(coursePayload(fields).competencyWeights).map(([key, weight]) => <AppText key={key} variant="caption">{competencies.find((item) => item.key === key)?.title} · {String(weight).replace('.', ',')}</AppText>)}<AppText variant="caption" tone="secondary">{mode === 'demo' ? 'Só a memória desta demonstração será atualizada.' : 'Ao confirmar, a cadeira será criada no servidor ligado à aplicação.'}</AppText><AppButton title={mode === 'demo' ? 'Confirmar na demonstração' : 'Criar no servidor'} loading={saving} disabled={!canSave || !!success} onPress={save} /><AppButton title="Continuar a editar" variant="outline" disabled={saving} onPress={() => setReview(false)} /></AppCard>}
    <AppButton title="Voltar às cadeiras" variant="outline" disabled={saving} onPress={() => router.replace('/admin/courses')} />
  </>;
}
