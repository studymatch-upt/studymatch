import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useAnimatedValue } from 'react-native';
import { AppText } from '@/components/AppText';
import { BrandMark } from '@/components/BrandMark';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { matchingCluster, matchingOrbit } from './matchingVisual.ts';
import type { GeneratedGroup } from './projectApi';

const diameter = 224;
const center = diameter / 2;
const ringSizes = [86, 132, 185];

export function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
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

export function MatchingAnimation({ studentCount, reduceMotion }: { studentCount: number; reduceMotion: boolean }) {
  const { colors } = useTheme();
  const orbit = useAnimatedValue(0);
  const gather = useAnimatedValue(0);
  const pulse = useAnimatedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    const rotation = Animated.loop(Animated.timing(orbit, {
      toValue: 1, duration: 18000, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    const converge = Animated.timing(gather, {
      toValue: 1, duration: 1800, easing: Easing.inOut(Easing.cubic), useNativeDriver: true, isInteraction: false,
    });
    const breathing = Animated.loop(Animated.sequence([1, 0].map((toValue) => Animated.timing(pulse, {
      toValue, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false,
    }))));
    rotation.start();
    converge.start();
    breathing.start();
    return () => {
      rotation.reset();
      converge.stop();
      gather.setValue(0);
      breathing.reset();
    };
  }, [gather, orbit, pulse, reduceMotion]);

  return (
    <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessible accessibilityLabel="A gerar grupos… A analisar competências dos alunos"
      accessibilityLiveRegion="polite" accessibilityState={{ busy: true }}>
      <View style={styles.scene} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {ringSizes.map((size) => <Animated.View key={size} style={[styles.ring, {
          width: size, height: size, left: center - size / 2, top: center - size / 2,
          borderColor: colors.primaryBright,
          opacity: reduceMotion ? 0.18 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.28] }),
          transform: [{ scale: reduceMotion ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.055] }) }],
        }]} />)}
        <Animated.View style={[StyleSheet.absoluteFill, {
          transform: [{ rotate: reduceMotion ? '0deg' : orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
        }]}>
          {matchingOrbit(studentCount).map(({ start, end }, index) => (
            <Animated.View key={index} style={[styles.dot, {
              backgroundColor: index % 3 ? colors.primaryBright : colors.textSecondary,
              left: center - 3, top: center - 3,
              transform: [
                { translateX: reduceMotion ? start.x : gather.interpolate({ inputRange: [0, 1], outputRange: [start.x, end.x] }) },
                { translateY: reduceMotion ? start.y : gather.interpolate({ inputRange: [0, 1], outputRange: [start.y, end.y] }) },
              ],
            }]} />
          ))}
        </Animated.View>
        <View style={[styles.hub, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
          <BrandMark size={39} />
        </View>
      </View>
      <AppText variant="heading" style={styles.centered}>A gerar grupos…</AppText>
      <AppText tone="secondary" style={styles.centered}>A analisar competências dos alunos</AppText>
    </View>
  );
}

export function MatchingResultDiagram({ groups }: { groups: GeneratedGroup[] }) {
  const { colors } = useTheme();
  const circular = groups.length <= 8;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={circular ? styles.scene : styles.grid}>
      {circular && <View style={[styles.hub, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
        <BrandMark size={39} />
      </View>}
      {groups.map((group, index) => {
        const angle = index * (2 * Math.PI) / groups.length - Math.PI / 2;
        const points = matchingCluster(group.members.length);
        return (
          <View key={group.id} style={[styles.cluster, { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
            circular && { position: 'absolute', left: center + 77 * Math.cos(angle) - 24, top: center + 77 * Math.sin(angle) - 24 }]}>
            {points.map((point, memberIndex) => {
              const next = points[(memberIndex + 1) % points.length];
              return <View key={group.members[memberIndex].id} style={StyleSheet.absoluteFill}>
                {points.length > 1 && (points.length !== 2 || memberIndex === 0) && <View style={[styles.connection, {
                  backgroundColor: colors.primaryBright, left: 23 + (point.x + next.x) / 2 - Math.hypot(next.x - point.x, next.y - point.y) / 2,
                  top: 23 + (point.y + next.y) / 2, width: Math.hypot(next.x - point.x, next.y - point.y),
                  transform: [{ rotate: `${Math.atan2(next.y - point.y, next.x - point.x)}rad` }],
                }]} />}
                <View style={[styles.dot, {
                  left: 20 + point.x, top: 20 + point.y,
                  backgroundColor: memberIndex % 3 ? colors.primaryBright : colors.textSecondary,
                }]} />
              </View>;
            })}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: spacing.md, paddingBottom: spacing.xl, borderWidth: 1, borderRadius: radius.lg, alignItems: 'center', gap: spacing.xxs },
  scene: { width: diameter, height: diameter, alignSelf: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.sm },
  ring: { position: 'absolute', borderRadius: radius.pill, borderWidth: 1 },
  hub: { position: 'absolute', width: 58, height: 58, left: center - 29, top: center - 29, borderWidth: 1, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  cluster: { width: 48, height: 48, borderWidth: 1, borderRadius: radius.pill },
  dot: { position: 'absolute', width: 6, height: 6, borderRadius: radius.pill },
  connection: { position: 'absolute', height: 1, opacity: 0.36 },
  centered: { textAlign: 'center' },
});
