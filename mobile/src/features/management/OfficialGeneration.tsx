import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, useAnimatedValue, useWindowDimensions } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppText } from '@/components/AppText';
import { LabeledCompetencyRadar } from '@/features/student/CompetencyRadar';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { Avatar } from './ManagementUI';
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

export function OfficialGeneration({ generation, number, justGenerated, reduceMotion, onHistory, onViewGroups }: {
  generation: Generation; number: number; justGenerated: boolean; reduceMotion: boolean; onHistory: () => void; onViewGroups: (offset: number) => void;
}) {
  const offset = useRef(0);
  const sizes = generation.groups.map((group) => group.members.length);
  const memberCount = sizes.reduce((total, size) => total + size, 0);
  return <>
    {justGenerated && <GenerationSuccess groups={generation.groups} memberCount={memberCount} reduceMotion={reduceMotion}
      onHistory={onHistory} onViewGroups={() => onViewGroups(offset.current)} />}
    <AppCard style={styles.copy}>
      <AppText variant="heading" accessibilityRole="header">Geração {number}</AppText>
      <AppText tone="secondary">{dateLabel(generation.generatedAt)}</AppText>
      {!justGenerated && <AppText variant="label">{memberCount} {memberCount === 1 ? 'aluno' : 'alunos'} · {sizes.length} {sizes.length === 1 ? 'grupo' : 'grupos'}</AppText>}
      {!!sizes.length && <AppText tone="accent">{sizes.join(' + ')}</AppText>}
    </AppCard>
    <ScoreComparison groups={generation.groups} />
    <View style={styles.stack} onLayout={(event) => { offset.current = event.nativeEvent.layout.y; }}>
      {generation.groups.map((group) => <GeneratedGroupCard key={group.id} group={group} showContributions />)}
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
        <MatchingResultDiagram groups={groups} reduceMotion={reduceMotion} />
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

function ScoreRing({ value }: { value: number }) {
  const { colors } = useTheme();
  const segments = 48;
  return <View style={cardStyles.scoreRing} accessible accessibilityLabel={'Score ponderado ' + points(value) + ' em 100'}>
    {Array.from({ length: segments }, (_, index) => {
      const angle = index * Math.PI * 2 / segments - Math.PI / 2;
      return <View key={index} style={[cardStyles.scoreMark, {
        left: 34 + Math.cos(angle) * 32, top: 34 + Math.sin(angle) * 32,
        backgroundColor: index < Math.round(value * segments / 100) ? colors.accentText : colors.track,
      }]} />;
    })}
    <AppText variant="heading">{points(value)}</AppText>
    <AppText variant="caption" tone="secondary">/100</AppText>
  </View>;
}

function Accordion({ title, closeLabel, open, onToggle, children }: {
  title: string; closeLabel: string; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  const { colors } = useTheme();
  return <View style={[cardStyles.section, { borderColor: colors.border }]}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={cardStyles.toggle}>
      <AppText variant="label">{open ? closeLabel : title}</AppText>
      <AppText accessibilityElementsHidden importantForAccessibility="no" tone="accent">{open ? '⌃' : '⌄'}</AppText>
    </Pressable>
    {open && children}
  </View>;
}

function ScoreComparison({ groups }: { groups: GeneratedGroup[] }) {
  const scores = groups.flatMap((group) => group.explanation ? [{ group, score: group.explanation.groupScore }] : []);
  if (!scores.length) return null;
  const values = scores.map(({ score }) => score);
  const average = values.reduce((total, value) => total + value, 0) / values.length;
  return <AppCard style={styles.stack}>
    <AppText variant="heading">Equilíbrio entre grupos</AppText>
    <AppText variant="caption" tone="secondary">Média {points(average)} / 100 · Amplitude {points(Math.max(...values) - Math.min(...values))} pontos</AppText>
    {scores.map(({ group, score }) => <ProgressBar key={group.id} label={group.name + ' · ' + points(score)} value={score} />)}
  </AppCard>;
}

export function GeneratedGroupCard({ group, showContributions = false }: { group: GeneratedGroup; showContributions?: boolean }) {
  const explanation = group.explanation;
  const [whyOpen, setWhyOpen] = useState(false);
  const [radarOpen, setRadarOpen] = useState(false);
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const averages = explanation?.competencyAverages;
  const members = group.members.map((member) => ({ ...member, primary: deriveSpecialty(member.scores).primary }));

  return <AppCard style={styles.stack}>
    <View style={styles.spread}>
      <View style={styles.flex}>
        <AppText variant="heading">{group.name}</AppText>
        <AppText variant="caption" tone="secondary">{members.length} {members.length === 1 ? 'membro' : 'membros'}</AppText>
        {explanation && <AppText variant="caption" tone="secondary">Score ponderado</AppText>}
      </View>
      {explanation && <ScoreRing value={explanation.groupScore} />}
    </View>
    <View style={[cardStyles.members, { borderColor: colors.border }]}>
      {members.map((member) => <View key={member.id} style={cardStyles.member}>
        <Avatar name={member.name} />
        <View style={styles.flex}>
          <AppText variant="label">{member.name}</AppText>
          {member.primary && <AppText variant="caption" tone="secondary">{specialtyLabels[member.primary.key]}</AppText>}
        </View>
      </View>)}
    </View>
    <Accordion title="Porquê este grupo?" closeLabel="Recolher explicação" open={whyOpen} onToggle={() => setWhyOpen(!whyOpen)}>
      {explanation ? <View style={styles.copy}>
        <AppText>O score pondera as competências pelas prioridades do projeto.</AppText>
        <AppText tone="secondary">Overall da geração · {points(explanation.overallScore)} / 100</AppText>
        <AppText tone="secondary">Diferença para a média · {explanation.difference > 0 ? '+' : ''}{points(explanation.difference)} pontos</AppText>
        {showContributions && members.map((member) => {
          const strength = explanation.strengths[member.id];
          return strength && <AppText key={member.id} variant="caption">{member.name} · {competencyLabel(strength)}</AppText>;
        })}
        {!!explanation.missingCompetencies.length && <AppText variant="caption">A reforçar · {explanation.missingCompetencies.map(competencyLabel).join(', ')}</AppText>}
        {!!explanation.studentsWithoutData.length && <AppText variant="caption" tone="secondary">Perfis com dados insuficientes · {explanation.studentsWithoutData.length}</AppText>}
      </View> : <AppText tone="secondary">A explicação não está disponível nesta geração.</AppText>}
    </Accordion>
    <Accordion title="Ver radar da equipa" closeLabel="Recolher radar" open={radarOpen} onToggle={() => setRadarOpen(!radarOpen)}>
      {averages && Object.keys(averages).length > 0
        ? <LabeledCompetencyRadar size={Math.max(92, Math.min(164, width - 165))} scores={averages} />
        : <AppText tone="secondary">Sem médias de competências para mostrar.</AppText>}
    </Accordion>
  </AppCard>;
}

const cardStyles = StyleSheet.create({
  scoreRing: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  scoreMark: { position: 'absolute', width: 4, height: 4, borderRadius: 2 },
  section: { borderTopWidth: StyleSheet.hairlineWidth },
  toggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  members: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, gap: spacing.sm },
  member: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
