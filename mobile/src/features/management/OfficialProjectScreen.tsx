import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type ComponentRef } from 'react';
import { Keyboard, View, type ScrollView } from 'react-native';
import { AppBadge } from '@/components/AppBadge';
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
import { studentStyles as styles } from '@/features/student/StudentPage';
import { MatchingAnimation, useReduceMotion } from './MatchingAnimation';
import { generationEligibility, validGeneration } from './demoIntegration';
import { ManagementPage } from './ManagementUI';
import { makeWeights, type Weights } from './model';
import type { RegistrationStage, SprintProject } from './sprintModel';
import { dateLabel, OfficialGeneration } from './OfficialGeneration';
import {
  generationError, openOrGenerateGroups, parseWeightDraft, readGeneration, readOfficialProject, readProjectGroups,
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

export function OfficialProjectScreen({ id, teacherId, projectMetadata, registration, unitName, registrationControls, evaluation, onGroupsReady, onTemplateWeights }: {
  id: string; teacherId: string; projectMetadata: SprintProject; registration: RegistrationStage; unitName?: string;
  registrationControls: ReactNode; evaluation?: ReactNode; onGroupsReady: (generation: Generation) => void;
  onTemplateWeights: (weights: Weights) => void;
}) {
  const isTemplate = id === projectMetadata.templateId;
  const reduceMotion = useReduceMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const busy = useRef(false);
  const [project, setProject] = useState<OfficialProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [currentGeneration, setCurrentGeneration] = useState<Generation | null>(null);
  const [justGenerated, setJustGenerated] = useState(false);
  const [history, setHistory] = useState<GenerationSummary[] | null>(null);
  const [historyError, setHistoryError] = useState('');
  const [section, setSection] = useState<Section>('setup');
  const [pending, setPending] = useState<Action | null>(null);
  const [draft, setDraft] = useState<WeightDraft | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [generationUnconfirmed, setGenerationUnconfirmed] = useState(false);

  const restoreGroups = useEffectEvent((result: Generation) => {
    onGroupsReady(result);
  });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const detail = await readOfficialProject(id);
        if (detail.teacher.id !== teacherId) throw new Error('Este projeto pertence a outro professor.');
        if (isTemplate) {
          if (active) setHistory([]);
        } else if (detail.competencyWeights) {
          try {
            const { history: entries, current } = await readProjectGroups(id);
            if (active) {
              setHistory(entries);
              if (current) {
                setCurrentGeneration(current);
                setGeneration(current);
                setSection('result');
                if (validGeneration(current, detail.students?.map(({ id }) => id) ?? [])) restoreGroups(current);
              }
            }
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
  }, [id, teacherId, attempt, isTemplate]);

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
      const weights = values ? parseWeightDraft(values) : null;
      if (isTemplate) onTemplateWeights(makeWeights(competencies.map(({ key }) => (weights?.[key] ?? 1) * 100)));
      else setProject(await saveProjectWeights(id, weights));
      Keyboard.dismiss();
      setDraft(null);
      setNotice(values ? 'Pesos guardados.' : 'Pesos iguais repostos.');
    });
  }

  function generate() {
    Keyboard.dismiss();
    void run('generate', async () => {
      const latest = await readOfficialProject(id);
      if (latest.teacher.id !== teacherId) {
        setActionError('Este projeto pertence a outro professor.');
        return;
      }
      setProject(latest);
      const roster = latest.students?.map(({ id }) => id) ?? null;
      const blocked = generationEligibility(registration, projectMetadata.approvedIds, roster);
      if (blocked || !roster) {
        setActionError(blocked || 'A lista de participantes está indisponível.');
        return;
      }
      const { history: entries, current, created } = await openOrGenerateGroups(id);
      setHistory(entries);
      if (!validGeneration(current, roster)) throw new Error('A geração devolvida não corresponde aos participantes confirmados.');
      onGroupsReady(current);
      setJustGenerated(created);
      setCurrentGeneration(current);
      setGeneration(current);
      openSection('result');
    }, (cause) => {
      setGenerationUnconfirmed(!(cause instanceof ApiHttpError && [400, 404, 422].includes(cause.status)));
      return cause instanceof Error && cause.message.startsWith('A geração devolvida') ? cause.message : generationError(cause);
    });
  }

  function refreshHistory() {
    setHistoryError('');
    void run('history', async () => {
      const { history: entries, current } = await readProjectGroups(id);
      setHistory(entries);
      if (current) {
        setCurrentGeneration(current);
        setGeneration(current);
        setJustGenerated(false);
        if (validGeneration(current, project?.students?.map(({ id }) => id) ?? [])) onGroupsReady(current);
        openSection('result');
      }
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
  const weights = isTemplate
    ? toWeightDraft(Object.fromEntries(competencies.map(({ key }) => [key, projectMetadata.weights[key] / 100])))
    : project?.competencyWeights ? toWeightDraft(project.competencyWeights) : null;
  const generationNumber = (generationId: string) => {
    const entries = history ?? [];
    const index = entries.findIndex(({ id }) => id === generationId);
    return index >= 0 ? entries.length - index : 1;
  };
  const isPending = pending !== null;
  const blocked = generationEligibility(registration, projectMetadata.approvedIds, project?.students?.map(({ id }) => id) ?? null);
  return (
    <ManagementPage title={project?.name ?? projectMetadata.name} subtitle={unitName} backTo="/teacher/projects" scrollRef={scroll}>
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
        <SegmentedControl label="Secções do projeto" options={generation ? sections : sections.slice(0, isTemplate ? 2 : 3)}
          value={section} disabled={isPending} onChange={(next) => {
            setActionError('');
            if (next === 'history') openHistory();
            else {
              if (next === 'result' && currentGeneration && generation?.id !== currentGeneration.id) {
                setGeneration(currentGeneration);
                setJustGenerated(false);
              }
              openSection(next);
            }
          }} />
        {!!actionError && <AppText accessibilityLiveRegion="polite">{actionError}</AppText>}
        {!!notice && <AppText tone="accent" accessibilityLiveRegion="polite">{notice}</AppText>}
        {section === 'setup' && (pending === 'generate' ? <MatchingAnimation studentCount={project.students?.length ?? 0} reduceMotion={reduceMotion} /> : <>
          {!!project.description && <AppText tone="secondary">{project.description}</AppText>}
          {registrationControls}
          {!isTemplate && registration === 'closed' && history?.length === 0 && <MatchingAnimation ready studentCount={project.students?.length ?? 0} reduceMotion
            preferredSize={projectMetadata.groupSize} onGenerate={generate}
            title="Gerar grupos"
            disabled={isPending || !!draft || !!blocked || generationUnconfirmed} message={blocked ?? undefined} />}
          {(generationUnconfirmed || !!historyError) && <AppButton title="Verificar histórico" variant="secondary"
            onPress={() => { openSection('history'); refreshHistory(); }} />}
          {!generationUnconfirmed && !!history?.length && <AppButton title="Consultar histórico" variant="outline"
            disabled={isPending} onPress={openHistory} />}
          {evaluation}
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
          {!!history?.length && <AppText tone="secondary">O resultado mais recente é o que os alunos consultam.</AppText>}
          {history?.map((entry, index) => <AppCard key={entry.id} style={styles.stack}>
            {index === 0 && <AppText variant="caption" tone="accent">Mais recente</AppText>}
            <AppText variant="label">Geração {generationNumber(entry.id)}</AppText>
            <AppText tone="secondary">{dateLabel(entry.generatedAt)} · {entry.groupCount} {entry.groupCount === 1 ? 'grupo' : 'grupos'}</AppText>
            <AppButton title="Abrir geração" accessibilityLabel={`Abrir geração ${generationNumber(entry.id)}`} variant="secondary" size="sm"
              disabled={isPending} onPress={() => selectGeneration(entry.id)} />
          </AppCard>)}
          {pending === 'read' && <LoadingState message="A abrir a geração…" />}

        </>}
        {section === 'result' && generation && <>
          {generation.id === projectMetadata.publication?.id && <AppBadge status="success" label="Grupos disponíveis para os alunos" />}
          <OfficialGeneration key={generation.id} generation={generation} number={generationNumber(generation.id)} justGenerated={justGenerated}
            reduceMotion={reduceMotion} onHistory={openHistory} onViewGroups={(offset) => scroll.current?.scrollTo({ y: offset, animated: !reduceMotion })} />
          {generation.id === projectMetadata.publication?.id && evaluation}
        </>}
      </>}
    </ManagementPage>
  );
}
