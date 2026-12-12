import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View, useAnimatedValue } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { AppText } from '@/components/AppText';
import { BrandMark } from '@/components/BrandMark';
import { competencies } from '@/features/student/questionnaire';
import { radius, spacing } from '@/theme/tokens';
import { matchingCluster, matchingOrbit } from './matchingVisual.ts';
import type { GeneratedGroup } from './projectApi';

const center = 110;
const ringSizes = [75, 120, 166, 203];
const particles = ['#76BFFF', '#A8E8FF', '#8F9DFF', '#C9BBFF', '#63DAE0', '#E2ECFF'];
const nativeDriver = Platform.OS !== 'web';
const phases = ['A analisar competências…', 'A procurar complementaridade…', 'A gerar grupos…'];

export function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof globalThis.matchMedia === 'function') {
      const query = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
      const sync = () => setReduceMotion(query.matches);
      sync();
      query.addEventListener('change', sync);
      return () => query.removeEventListener('change', sync);
    }
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      changed = true;
      setReduceMotion(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active && !changed) setReduceMotion(value);
    }).catch(() => {});
    return () => { active = false; subscription.remove(); };
  }, []);
  return reduceMotion;
}

export function MatchingAnimation({ studentCount, reduceMotion, ready = false, preferredSize, onGenerate, title, disabled, message }: {
  studentCount: number; reduceMotion: boolean; ready?: boolean; preferredSize?: number;
  onGenerate?: () => void; title?: string; disabled?: boolean; message?: string;
}) {
  const orbit = useAnimatedValue(0);
  const gather = useAnimatedValue(0);
  const pulse = useAnimatedValue(0);
  const [phase, setPhase] = useState(0);
  const positions = useMemo(() => matchingOrbit(studentCount), [studentCount]);
  const animate = !ready && !reduceMotion;

  useEffect(() => {
    if (ready) return;
    const middle = setTimeout(() => setPhase(1), 650);
    const last = setTimeout(() => setPhase(2), 1450);
    return () => { clearTimeout(middle); clearTimeout(last); };
  }, [ready]);

  useEffect(() => {
    if (!animate) return;
    const rotation = Animated.loop(Animated.timing(orbit, {
      toValue: 1, duration: 18000, easing: Easing.linear, useNativeDriver: nativeDriver, isInteraction: false,
    }));
    const converge = Animated.timing(gather, {
      toValue: 1, duration: 1800, easing: Easing.inOut(Easing.cubic), useNativeDriver: nativeDriver, isInteraction: false,
    });
    const breathing = Animated.loop(Animated.sequence([1, 0].map((toValue) => Animated.timing(pulse, {
      toValue, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver, isInteraction: false,
    }))));
    rotation.start();
    converge.start();
    breathing.start();
    return () => { rotation.stop(); converge.stop(); breathing.stop(); };
  }, [animate, gather, orbit, pulse]);

  return <View style={styles.panel}>
    {ready && <View style={styles.stats}>
      {[[studentCount, 'Participantes'], [preferredSize, 'Tamanho pretendido'], [competencies.length, 'Competências']].map(([value, label]) =>
        <View key={label} style={styles.stat}><AppText variant="heading" style={styles.white}>{value}</AppText><AppText variant="caption" style={styles.soft}>{label}</AppText></View>)}
    </View>}
    <View style={styles.scene} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {ringSizes.map((size) => <Animated.View key={size} style={[styles.ring, {
        width: size, height: size, left: center - size / 2, top: center - size / 2,
        opacity: animate ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.45] }) : 0.28,
        transform: [{ scale: animate ? pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] }) : 1 }],
      }]} />)}
      <Animated.View style={[StyleSheet.absoluteFill, {
        transform: [{ rotate: animate ? orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) : '0deg' }],
      }]}>
        {animate && positions.map(({ end }, index) => {
          const next = positions[index + 3]?.end;
          return next && index % 3 === 0 && <Animated.View key={'bond-' + index} style={{
            opacity: gather.interpolate({ inputRange: [0, 0.8, 1], outputRange: [0, 0, 1] }),
          }}><Bond from={end} to={next} origin={center} /></Animated.View>;
        })}
        {positions.map(({ start, end }, index) => <Animated.View key={index} style={[styles.dot, {
          backgroundColor: particles[index % particles.length], left: center - 3, top: center - 3,
          transform: [
            { translateX: animate ? gather.interpolate({ inputRange: [0, 1], outputRange: [start.x, end.x] }) : start.x },
            { translateY: animate ? gather.interpolate({ inputRange: [0, 1], outputRange: [start.y, end.y] }) : start.y },
          ],
        }]} />)}
      </Animated.View>
      <View style={styles.hub}><BrandMark size={34} /></View>
    </View>
    <View accessibilityLiveRegion="polite" accessibilityState={{ busy: !ready }}>
      <AppText variant="heading" style={styles.white}>{ready ? message ? 'Geração indisponível' : 'Pronto para gerar' : phases[phase]}</AppText>
    </View>
    {ready && <>
      <AppText variant="caption" style={styles.soft}>{message ?? 'O servidor distribui os alunos em grupos de quatro ou cinco.'}</AppText>
      <AppButton title={title ?? 'Gerar grupos'} disabled={disabled} onPress={onGenerate} />
      <View style={styles.legend}>
        {competencies.map(({ key, title }, index) => <View key={key} style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: particles[index] }]} />
          <AppText variant="caption" style={styles.legendText}>{title}</AppText>
        </View>)}
      </View>
    </>}
  </View>;
}

function Bond({ from, to, origin }: { from: { x: number; y: number }; to: { x: number; y: number }; origin: number }) {
  const width = Math.hypot(to.x - from.x, to.y - from.y);
  return <View style={[styles.connection, {
    width, left: origin + (from.x + to.x - width) / 2, top: origin + (from.y + to.y) / 2,
    transform: [{ rotate: Math.atan2(to.y - from.y, to.x - from.x) + 'rad' }],
  }]} />;
}

export function MatchingResultDiagram({ groups, reduceMotion }: { groups: GeneratedGroup[]; reduceMotion: boolean }) {
  const spread = useAnimatedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    const reveal = Animated.timing(spread, { toValue: 1, duration: 400, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver });
    reveal.start();
    return () => reveal.stop();
  }, [reduceMotion, spread]);
  return <View style={styles.grid}>
    {groups.map((group) => {
      const points = matchingCluster(group.members.length);
      return <View key={group.id} style={styles.clusterItem}>
        <View style={styles.cluster} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[StyleSheet.absoluteFill, {
            transform: [{ scale: reduceMotion ? 1 : spread.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }],
          }]}>
            {points.map((point, index) => <View key={group.members[index].id} style={StyleSheet.absoluteFill}>
              {points.length > 1 && <Bond from={point} to={points[(index + 1) % points.length]} origin={25} />}
              <View style={[styles.dot, { left: 22 + point.x, top: 22 + point.y, backgroundColor: particles[index % particles.length] }]} />
            </View>)}
          </Animated.View>
        </View>
        <AppText variant="caption" style={styles.soft}>{group.name}</AppText>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  panel: { padding: spacing.md, borderWidth: 1, borderColor: '#315581', borderRadius: radius.lg, gap: spacing.sm, backgroundColor: '#102746' },
  scene: { width: center * 2, height: center * 2, alignSelf: 'center' },
  stats: { flexDirection: 'row', gap: spacing.xxs },
  stat: { flex: 1, minWidth: 0, paddingVertical: spacing.xs, paddingHorizontal: spacing.xxs, borderColor: '#315581', borderWidth: 1, borderRadius: radius.md, backgroundColor: '#19375E', justifyContent: 'center' },
  white: { color: '#F3F8FF', textAlign: 'center' },
  soft: { color: '#CBDBF2', textAlign: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.xxs },
  legendItem: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  legendText: { flexShrink: 1, color: '#CBDBF2' },
  swatch: { width: 7, height: 7, borderRadius: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, backgroundColor: '#102746', borderRadius: radius.lg, padding: spacing.md },
  ring: { position: 'absolute', borderRadius: radius.pill, borderWidth: 1, borderColor: '#7AB6FF' },
  hub: { position: 'absolute', width: 50, height: 50, left: center - 25, top: center - 25, borderWidth: 1, borderRadius: radius.pill, borderColor: '#4C79AA', backgroundColor: '#163A65', alignItems: 'center', justifyContent: 'center' },
  clusterItem: { alignItems: 'center', gap: spacing.xxs, width: 70 },
  cluster: { width: 52, height: 52, borderWidth: 1, borderRadius: radius.pill, borderColor: '#4C79AA', backgroundColor: '#163A65' },
  dot: { position: 'absolute', width: 6, height: 6, borderRadius: radius.pill, shadowColor: '#81C6FF', shadowOpacity: 0.8, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  connection: { position: 'absolute', height: 1, opacity: 0.5, backgroundColor: '#8BB9EF' },
});
