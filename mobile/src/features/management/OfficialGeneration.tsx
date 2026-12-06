import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View, useAnimatedValue } from 'react-native';
import { AppBadge } from '@/components/AppBadge';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppText } from '@/components/AppText';
import { ProgressBar } from '@/components/ProgressBar';
import { competencies } from '@/features/student/questionnaire';
import { deriveSpecialty, specialtyLabels } from '@/features/student/specialty';
import { studentStyles as styles } from '@/features/student/StudentPage';
import { MatchingResultDiagram } from './MatchingAnimation';
import type { GeneratedGroup, Generation } from './projectApi';

const formatter = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 });
export const dateLabel = (value: string) => new Date(value).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short' });
const points = (value: number) => formatter.format(value);
const competencyLabel = (key: string) => competencies.find((item) => item.key === key)?.title ?? key;

export function OfficialGeneration({ generation, justGenerated, reduceMotion, onHistory, onViewGroups }: {
  generation: Generation; justGenerated: boolean; reduceMotion: boolean; onHistory: () => void; onViewGroups: (offset: number) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const offset = useRef(0);
  const sizes = generation.groups.map((group) => group.members.length);
  const memberCount = sizes.reduce((total, size) => total + size, 0);
  return <>
    {justGenerated && <GenerationSuccess groups={generation.groups} memberCount={memberCount} reduceMotion={reduceMotion}
      onHistory={onHistory} onViewGroups={() => onViewGroups(offset.current)} />}
    <AppCard style={styles.copy}>
      <AppText variant="heading" accessibilityRole="header">Geração {generation.id}</AppText>
      <AppText tone="secondary">{dateLabel(generation.generatedAt)}</AppText>
      {!justGenerated && <AppText variant="label">{memberCount} {memberCount === 1 ? 'aluno' : 'alunos'} · {sizes.length} {sizes.length === 1 ? 'grupo' : 'grupos'}</AppText>}
      {!!sizes.length && <AppText tone="accent">{sizes.join(' + ')}</AppText>}
    </AppCard>
    <View style={styles.stack} onLayout={(event) => { offset.current = event.nativeEvent.layout.y; }}>
      {generation.groups.map((group) => <GeneratedGroupCard key={group.id} group={group} expanded={expanded === group.id}
        onToggle={() => setExpanded(expanded === group.id ? null : group.id)} />
      )}
    </View>
  </>;
}

function GenerationSuccess({ groups, memberCount, reduceMotion, onHistory, onViewGroups }: {
  groups: GeneratedGroup[]; memberCount: number; reduceMotion: boolean; onHistory: () => void; onViewGroups: () => void;
}) {
  const reveal = useAnimatedValue(0.35);
  useEffect(() => {
    if (reduceMotion) return;
    const transition = Animated.timing(reveal, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    transition.start();
    return () => transition.stop();
  }, [reduceMotion, reveal]);
  return (
    <Animated.View style={{ opacity: reduceMotion ? 1 : reveal }}>
      <AppCard style={styles.stack}>
        <MatchingResultDiagram groups={groups} />
        <View accessibilityLiveRegion="polite">
          <AppText accessibilityRole="header" variant="title" style={{ textAlign: 'center' }}>Grupos gerados</AppText>
          <AppText tone="secondary" style={{ textAlign: 'center' }}>
            {memberCount} {memberCount === 1 ? 'aluno distribuído' : 'alunos distribuídos'} · {groups.length} {groups.length === 1 ? 'grupo' : 'grupos'}
          </AppText>
        </View>
        <AppButton title="Ver grupos" onPress={onViewGroups} />
        <AppButton title="Consultar histórico" variant="outline" onPress={onHistory} />
      </AppCard>
    </Animated.View>
  );
}

function GeneratedGroupCard({ group, expanded, onToggle }: { group: GeneratedGroup; expanded: boolean; onToggle: () => void }) {
  const explanation = group.explanation;
  const members = group.members.map((member) => ({ ...member, primary: deriveSpecialty(member.scores).primary }));
  const specialties = [...new Set(members.flatMap(({ primary }) => primary ? [specialtyLabels[primary.key]] : []))];
  return (
    <AppCard style={styles.stack}>
      <View style={styles.spread}>
        <View style={styles.flex}>
          <AppText variant="heading">Grupo {group.number}</AppText>
          <AppText variant="caption" tone="secondary">{members.length} {members.length === 1 ? 'membro' : 'membros'}</AppText>
        </View>
        {explanation && <AppBadge status="info" label={`${points(explanation.groupScore)} / 100`} />}
      </View>
      {!!specialties.length && <AppText variant="caption" tone="secondary">{specialties.join(' · ')}</AppText>}
      {!!explanation?.missingCompetencies.length && <AppBadge status="warning" label="Competências a reforçar" />}
      {!!explanation?.studentsWithoutData.length && <AppBadge status="warning" label="Perfis com dados insuficientes" />}
      <AppButton size="sm" variant="secondary" title={expanded ? 'Recolher grupo' : 'Ver membros e explicação'}
        accessibilityLabel={expanded ? `Recolher grupo ${group.number}` : `Ver grupo ${group.number}`}
        accessibilityHint="Membros e explicação da composição" onPress={onToggle} />
      {expanded && <>
        <AppText variant="label" accessibilityRole="header">Membros</AppText>
        {members.map((member) => {
          const strength = explanation?.strengths[member.id];
          const score = strength ? member.scores[strength] : undefined;
          return <View key={member.id} style={styles.copy}>
            <AppText variant="label">{member.name}{member.primary
              ? <AppText variant="caption" tone="secondary"> ({specialtyLabels[member.primary.key]})</AppText> : null}</AppText>
            {strength && <AppText variant="caption" tone="accent">Para este projeto · {competencyLabel(strength)}{score === undefined ? '' : ` · ${points(score)} / 100`}</AppText>}
            {explanation?.studentsWithoutData.includes(member.id) && <AppText variant="caption" tone="secondary">Dados insuficientes nesta geração</AppText>}
          </View>;
        })}
        <AppText variant="label" accessibilityRole="header">Explicação da composição</AppText>
        {explanation ? <>
          <AppText>Média geral · {points(explanation.overallScore)} / 100</AppText>
          <AppText tone="secondary">Diferença para a média · {explanation.difference > 0 ? '+' : ''}{points(explanation.difference)} pontos</AppText>
          <AppText variant="label">Médias das competências</AppText>
          {competencies.map(({ key, title }) => {
            const score = explanation.competencyAverages[key];
            return score === undefined ? null : <View style={styles.copy} key={key}>
              <View style={styles.spread}>
                <AppText style={styles.flex} variant="caption">{title}</AppText>
                <AppText variant="caption" tone="accent">{points(score)} / 100</AppText>
              </View>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><ProgressBar value={score} /></View>
            </View>;
          })}
          {!!explanation.missingCompetencies.length && <AppText variant="caption" tone="secondary">A reforçar · {explanation.missingCompetencies.map(competencyLabel).join(', ')}</AppText>}
        </> : <AppText tone="secondary">Esta geração tem os membros guardados. A explicação ainda não estava disponível quando foi criada.</AppText>}
      </>}
    </AppCard>
  );
}
