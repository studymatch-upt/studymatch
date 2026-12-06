import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useRouter } from 'expo-router';
import { Keyboard, Pressable, type ScrollView, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppText } from '@/components/AppText';
import { BrandMark } from '@/components/BrandMark';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { adminError, listAdminStudents } from '@/features/admin/adminApi';
import type { AdminUser } from '@/features/admin/adminModel';
import { competencies } from '@/features/student/questionnaire';
import { StudentPage, studentStyles } from '@/features/student/StudentPage';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { createOfficialProject, parseWeightDraft, toWeightDraft, type WeightDraft } from './projectApi';

const steps = ['Dados gerais', 'Alunos elegíveis', 'Pesos das competências', 'Revisão antes de criar'];

export function OfficialProjectForm({ teacherId }: { teacherId: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const mounted = useRef(true);
  const submitting = useRef(false);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [students, setStudents] = useState<AdminUser[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [rosterError, setRosterError] = useState('');
  const [retry, setRetry] = useState(0);
  const [weights, setWeights] = useState<WeightDraft | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!teacherId) return;
    let active = true;
    void listAdminStudents().then((items) => {
      if (active) setStudents(items);
    }).catch((cause) => { if (active) setRosterError(adminError(cause)); });
    return () => { active = false; };
  }, [teacherId, retry]);

  const search = query.trim().toLocaleLowerCase('pt-PT');
  const visible = students?.filter((student) =>
    student.name.toLocaleLowerCase('pt-PT').includes(search) || student.studentNumber?.includes(search)) ?? [];

  function goTo(next: number) {
    Keyboard.dismiss();
    setError('');
    setStep(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function next() {
    try {
      if (step === 0 && !name.trim()) throw new Error('Preenche o nome do projeto.');
      if (step === 1 && !selected.length) throw new Error('Seleciona pelo menos um aluno.');
      if (step === 2 && weights) parseWeightDraft(weights);
      goTo(step + 1);
    } catch (cause) { setError(adminError(cause)); }
  }

  async function save() {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError('');
    Keyboard.dismiss();
    try {
      const project = await createOfficialProject({
        name: name.trim(), description: description.trim(), teacherId, studentIds: selected,
        competencyWeights: weights ? parseWeightDraft(weights) : null,
      });
      if (mounted.current) router.replace({ pathname: '/official-project/[id]', params: { id: project.id } });
    } catch (cause) {
      if (mounted.current) setError(adminError(cause));
    } finally {
      submitting.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <StudentPage title="Criar projeto" subtitle={`Passo ${step + 1} de ${steps.length}`} detail backTo="/official-projects"
      scrollRef={scroll} headerAccessory={<BrandMark size={39} />}>
      {!teacherId ? <EmptyState title="Seleciona um professor" description="Abre a lista de projetos e escolhe um professor." /> : <>
        <View style={styles.stepper} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {steps.map((label, index) => <View key={label} style={styles.step}>
            {index > 0 && <View style={[styles.stepLine, { backgroundColor: index <= step ? colors.primary : colors.border }]} />}
            <View style={[styles.stepCircle, { borderColor: index <= step ? colors.primary : colors.border,
              backgroundColor: index <= step ? colors.primary : colors.surface }]}>
              <AppText variant="caption" style={{ color: index <= step ? colors.onPrimary : colors.textSecondary }}>
                {index < step ? '✓' : index + 1}
              </AppText>
            </View>
          </View>)}
        </View>
        <AppText variant="heading" accessibilityRole="header">{steps[step]}</AppText>
        {step === 0 && <>
          <AppInput label="Nome do projeto" placeholder="Insere o nome do projeto" value={name} onChangeText={setName} maxLength={120} />
          <AppInput label="Descrição (opcional)" placeholder="Descreve brevemente o projeto" value={description}
            onChangeText={setDescription} multiline maxLength={2000} style={styles.description} />
        </>}
        {step === 1 && <>
          {!!rosterError && <>
            <AppText accessibilityLiveRegion="polite">{rosterError}</AppText>
            <AppButton title="Tentar novamente" variant="outline" onPress={() => { setRosterError(''); setRetry((value) => value + 1); }} />
          </>}
          {!students && !rosterError && <LoadingState message="A carregar alunos…" />}
          {!!students && <>
            <AppInput label="Pesquisar alunos" placeholder="Nome ou número de aluno" value={query} onChangeText={setQuery} />
            <View style={studentStyles.spread}>
              <AppText variant="label">{selected.length} {selected.length === 1 ? 'selecionado' : 'selecionados'}</AppText>
              {!!students.length && <AppButton title={selected.length === students.length ? 'Limpar seleção' : 'Selecionar todos'}
                size="sm" variant="outline" onPress={() => setSelected(selected.length === students.length ? [] : students.map(({ id }) => id))} />}
            </View>
            {visible.length ? <AppCard style={styles.list}>
              {visible.map((student) => {
                const checked = selected.includes(student.id);
                return <Pressable key={student.id} accessibilityRole="checkbox" accessibilityLabel={student.name}
                  accessibilityState={{ checked }} style={[styles.row, { borderBottomColor: colors.border }]}
                  onPress={() => setSelected((current) => current.includes(student.id) ? current.filter((id) => id !== student.id) : [...current, student.id])}>
                  <View style={[styles.checkbox, { backgroundColor: checked ? colors.primary : colors.surface, borderColor: checked ? colors.primary : colors.border }]}>
                    {checked && <AppText variant="caption" style={{ color: colors.onPrimary }}>✓</AppText>}
                  </View>
                  <View style={studentStyles.flex}>
                    <AppText variant="label">{student.name}</AppText>
                    {!!student.studentNumber && <AppText variant="caption" tone="secondary">{student.studentNumber}</AppText>}
                  </View>
                </Pressable>;
              })}
            </AppCard> : <EmptyState title="Sem alunos" description="Nenhum aluno corresponde à pesquisa." />}
          </>}
        </>}
        {step === 2 && <>
          <AppText tone="secondary">{weights ? 'Cada peso vai de 0 a 100%. Pelo menos um tem de ser positivo.' : 'Por defeito, todas as competências têm o mesmo peso.'}</AppText>
          {weights && competencies.map(({ key, title }) => <AppInput key={key} label={title} accessibilityLabel={`Peso de ${title}`}
            value={weights[key]} onChangeText={(text) => setWeights({ ...weights, [key]: text })} keyboardType="decimal-pad"
            selectTextOnFocus rightAccessory={<AppText tone="secondary">%</AppText>} />)}
          <AppButton title={weights ? 'Usar pesos iguais' : 'Personalizar pesos'} variant="outline"
            onPress={() => setWeights(weights ? null : toWeightDraft({}))} />
        </>}
        {step === 3 && <AppCard style={styles.list}>
          {[
            { label: 'Dados gerais', detail: [name.trim(), description.trim()].filter(Boolean).join('\n') },
            { label: 'Alunos elegíveis', detail: `${selected.length} ${selected.length === 1 ? 'aluno selecionado' : 'alunos selecionados'}` },
            { label: 'Pesos das competências', detail: weights ? competencies.map(({ key, title }) => `${title} · ${weights[key]}%`).join('\n') : 'Pesos iguais' },
          ].map(({ label, detail }, index) => <Pressable key={label} accessibilityRole="button"
            accessibilityLabel={`Editar ${label.toLocaleLowerCase('pt-PT')}`} disabled={saving}
            style={[styles.row, { borderBottomColor: colors.border }]} onPress={() => goTo(index)}>
            <View style={[studentStyles.copy, studentStyles.flex]}>
              <AppText variant="label">{label}</AppText>
              <AppText variant="caption" tone="secondary">{detail}</AppText>
            </View>
            <AppText tone="accent">›</AppText>
          </Pressable>)}
        </AppCard>}
        {!!error && <AppText accessibilityLiveRegion="polite" style={{ color: colors.error.text }}>{error}</AppText>}
        <View style={styles.footer}>
          {step > 0 && <AppButton title="Anterior" variant="outline" disabled={saving} style={studentStyles.flex} onPress={() => goTo(step - 1)} />}
          {step < 3
            ? <AppButton title="Seguinte" style={studentStyles.flex} disabled={step === 1 && (!students || !students.length)} onPress={next} />
            : <AppButton title="Criar projeto" style={studentStyles.flex} loading={saving} onPress={save} />}
        </View>
      </>}
    </StudentPage>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignSelf: 'stretch' },
  step: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stepCircle: { width: 30, height: 30, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepLine: { position: 'absolute', height: 1, width: '100%', right: '50%' },
  description: { minHeight: 116, textAlignVertical: 'top', paddingTop: spacing.sm },
  list: { paddingVertical: 0 },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.xs, gap: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  checkbox: { width: 23, height: 23, borderRadius: radius.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm, marginTop: 'auto', paddingTop: spacing.sm },
});
