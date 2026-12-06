import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, View, type ScrollView } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { SegmentedControl } from '@/components/SegmentedControl';
import { adminError } from '@/features/admin/adminApi';
import { competencies } from '@/features/student/questionnaire';
import { ApiHttpError } from '@/features/student/studentApi';
import { StudentPage, studentStyles as styles } from '@/features/student/StudentPage';
import { MatchingAnimation, useReduceMotion } from './MatchingAnimation';
import { dateLabel, OfficialGeneration } from './OfficialGeneration';
import {
  generateGroups, generationError, listGenerations, parseWeightDraft, readGeneration, readOfficialProject,
  saveProjectWeights, toWeightDraft, type Generation, type GenerationSummary, type OfficialProjectDetail, type WeightDraft,
} from './projectApi';

const sections = [
  { value: 'setup', label: 'Geração' },
  { value: 'students', label: 'Alunos' },
  { value: 'history', label: 'Histórico' },
  { value: 'result', label: 'Grupos' },
] as const;
type Section = typeof sections[number]['value'];
type Action = 'weights' | 'generate' | 'history' | 'read';

export function OfficialProjectScreen({ id }: { id: string }) {
  const reduceMotion = useReduceMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const busy = useRef(false);
  const [project, setProject] = useState<OfficialProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [justGenerated, setJustGenerated] = useState(false);
  const [history, setHistory] = useState<GenerationSummary[] | null>(null);
  const [historyError, setHistoryError] = useState('');
  const [section, setSection] = useState<Section>('setup');
  const [pending, setPending] = useState<Action | null>(null);
  const [draft, setDraft] = useState<WeightDraft | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [generationUnconfirmed, setGenerationUnconfirmed] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const detail = await readOfficialProject(id);
        if (detail.competencyWeights) {
          try {
            const entries = await listGenerations(id);
            if (active) setHistory(entries);
          } catch (cause) {
            if (active) setHistoryError(adminError(cause));
          }
        }
        if (active) setProject(detail);
      } catch (cause) {
        if (active) setLoadError(adminError(cause));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [id, attempt]);

  function openSection(next: Section) {
    Keyboard.dismiss();
    setSection(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  async function run(action: Action, work: () => Promise<void>, onError = adminError) {
    if (busy.current) return;
    busy.current = true;
    setPending(action);
    setActionError('');
    setNotice('');
    try { await work(); }
    catch (cause) { setActionError(onError(cause)); }
    finally { busy.current = false; setPending(null); }
  }

  function saveWeights(values: WeightDraft | null) {
    void run('weights', async () => {
      if (!values) Keyboard.dismiss();
      const updated = await saveProjectWeights(id, values ? parseWeightDraft(values) : null);
      Keyboard.dismiss();
      setProject(updated);
      setDraft(null);
      setNotice(values ? 'Pesos guardados.' : 'Pesos iguais repostos.');
    });
  }

  function generate() {
    Keyboard.dismiss();
    void run('generate', async () => {
      const result = await generateGroups(id);
      setJustGenerated(true);
      setGeneration(result);
      setHistory((previous) => previous && [
        { id: result.id, generatedAt: result.generatedAt, groupCount: result.groups.length },
        ...previous.filter((entry) => entry.id !== result.id),
      ]);
      openSection('result');
    }, (cause) => {
      setGenerationUnconfirmed(!(cause instanceof ApiHttpError && [400, 404, 422].includes(cause.status)));
      return generationError(cause);
    });
  }

  function refreshHistory() {
    setHistoryError('');
    void run('history', async () => {
      setHistory(await listGenerations(id));
      setGenerationUnconfirmed(false);
    }, (cause) => { setHistoryError(adminError(cause)); return ''; });
  }

  function openHistory() {
    openSection('history');
    if (history === null) refreshHistory();
  }

  function selectGeneration(generationId: string) {
    void run('read', async () => {
      setGeneration(await readGeneration(id, generationId));
      setJustGenerated(false);
      openSection('result');
    });
  }

  const available = !!project?.competencyWeights;
  const weights = project?.competencyWeights ? toWeightDraft(project.competencyWeights) : null;
  const isPending = pending !== null;
  return (
    <StudentPage title={project?.name ?? 'Projeto do servidor'} subtitle={project?.teacher.name} detail backTo="/official-projects" scrollRef={scroll}>
      {loading && <LoadingState message="A carregar o projeto…" />}
      {!!loadError && <>
        <AppText accessibilityLiveRegion="polite">{loadError}</AppText>
        <AppButton title="Tentar novamente" onPress={() => { setLoadError(''); setLoading(true); setAttempt((value) => value + 1); }} />
      </>}
      {!!project && !available && <>
        <EmptyState title="Gerações indisponíveis" description="Esta versão da API permite consultar os grupos anteriores. A gestão de gerações precisa do backend do Sprint 3." />
        {project.groups.map((group) => <AppCard key={group.id} style={styles.copy}>
          <AppText variant="heading">{group.name}</AppText>
          <AppText>{group.members.map((member) => member.name).join(', ')}</AppText>
        </AppCard>)}
      </>}
      {!!project && available && <>
        <SegmentedControl label="Secções do projeto" options={generation ? sections : sections.slice(0, 3)}
          value={section} disabled={isPending} onChange={(next) => {
            setActionError('');
            if (next === 'history') openHistory();
            else openSection(next);
          }} />
        {!!actionError && <AppText accessibilityLiveRegion="polite">{actionError}</AppText>}
        {!!notice && <AppText tone="accent" accessibilityLiveRegion="polite">{notice}</AppText>}
        {section === 'setup' && (pending === 'generate' ? <MatchingAnimation studentCount={project.students?.length ?? 0} reduceMotion={reduceMotion} /> : <>
          {!!project.description && <AppText tone="secondary">{project.description}</AppText>}
          <AppCard style={styles.stack}>
            <AppText variant="heading">{project.students?.length ?? 0} alunos elegíveis</AppText>
            <AppText variant="caption" tone="secondary">A distribuição usa as competências dos alunos e os pesos do projeto.</AppText>
            <AppButton title={generation || history?.length ? 'Gerar novamente' : 'Gerar grupos'}
              disabled={isPending || !!draft || generationUnconfirmed} onPress={generate} />
            {generationUnconfirmed && <AppButton title="Verificar histórico" variant="secondary"
              onPress={() => { openSection('history'); refreshHistory(); }} />}
            {!generationUnconfirmed && !!history?.length && <AppButton title="Consultar histórico" variant="outline"
              disabled={isPending} onPress={openHistory} />}
          </AppCard>
          <AppCard style={styles.stack}>
            <AppText variant="heading">Pesos das competências</AppText>
            {draft ? <>
              <AppText variant="caption" tone="secondary">Cada peso vai de 0 a 100%. Pelo menos um tem de ser positivo.</AppText>
              {competencies.map(({ key, title }) => (
                <AppInput key={key} label={title} accessibilityLabel={`Peso de ${title}`} value={draft[key]}
                  editable={!isPending} keyboardType="decimal-pad" selectTextOnFocus
                  rightAccessory={<AppText tone="secondary">%</AppText>}
                  onChangeText={(text) => setDraft({ ...draft, [key]: text })} />
              ))}
              <AppButton title="Guardar pesos" loading={pending === 'weights'} disabled={isPending} onPress={() => saveWeights(draft)} />
              <AppButton title="Cancelar edição" disabled={isPending} variant="outline" onPress={() => { setDraft(null); setActionError(''); }} />
            </> : <>
              {weights && competencies.map(({ key, title }) => <View key={key} style={styles.spread}>
                <AppText variant="caption" style={styles.flex}>{title}</AppText>
                <AppText variant="caption" tone="accent">{weights[key].replace('.', ',')}%</AppText>
              </View>)}
              <AppButton title="Editar pesos" variant="secondary" size="sm" disabled={isPending} onPress={() => { setDraft(weights); setNotice(''); setActionError(''); }} />
              <AppButton title="Repor pesos iguais" variant="outline" size="sm" disabled={isPending} onPress={() => saveWeights(null)} />
            </>}
          </AppCard>
        </>)}
        {section === 'students' && <>
          <AppText variant="heading" accessibilityRole="header">Alunos elegíveis</AppText>
          {project.students?.length ? <AppCard style={styles.stack}>
            {project.students.map((student) => <View key={student.id} style={styles.copy}>
              <AppText>{student.name}</AppText>
              {!!student.studentNumber && <AppText variant="caption" tone="secondary">{student.studentNumber}</AppText>}
            </View>)}
          </AppCard> : <EmptyState title="Sem alunos elegíveis" description="O servidor não devolveu alunos associados ao projeto." />}
        </>}
        {section === 'history' && <>
          <AppText variant="heading" accessibilityRole="header">Histórico de gerações</AppText>
          {!!historyError && <AppText accessibilityLiveRegion="polite">{historyError}</AppText>}
          <AppButton title="Atualizar histórico" variant="outline" loading={pending === 'history'} disabled={isPending} onPress={refreshHistory} />
          {history?.length === 0 && <EmptyState title="Sem gerações" description="As gerações deste projeto vão aparecer aqui." />}
          {!!history?.length && <AppText tone="secondary">Podes alterar os pesos e gerar novamente. As gerações anteriores são preservadas.</AppText>}
          {history?.map((entry, index) => <AppCard key={entry.id} style={styles.stack}>
            {index === 0 && <AppText variant="caption" tone="accent">Mais recente</AppText>}
            <AppText variant="label">Geração {entry.id}</AppText>
            <AppText tone="secondary">{dateLabel(entry.generatedAt)} · {entry.groupCount} {entry.groupCount === 1 ? 'grupo' : 'grupos'}</AppText>
            <AppButton title="Abrir geração" accessibilityLabel={`Abrir geração ${entry.id}`} variant="secondary" size="sm"
              disabled={isPending} onPress={() => selectGeneration(entry.id)} />
          </AppCard>)}
          {pending === 'read' && <LoadingState message="A abrir a geração…" />}
          {!!history?.length && !generationUnconfirmed && <AppButton title="Rever pesos e gerar novamente" variant="outline"
            disabled={isPending} onPress={() => openSection('setup')} />}
        </>}
        {section === 'result' && generation && <OfficialGeneration key={generation.id} generation={generation}
          justGenerated={justGenerated} reduceMotion={reduceMotion} onHistory={openHistory}
          onViewGroups={(offset) => scroll.current?.scrollTo({ y: offset, animated: !reduceMotion })} />}
      </>}
    </StudentPage>
  );
}
