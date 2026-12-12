import { useState, type ComponentRef, type PropsWithChildren, type Ref } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Tabs, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppBadge } from '@/components/AppBadge';
import { DemoModeIndicator } from '@/components/DemoModeIndicator';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppText } from '@/components/AppText';
import { EntryHeader } from '@/components/EntryHeader';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { StudentIcon, type StudentIconName } from '@/features/student/StudentIcon';
import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, fontWeight, radius, spacing } from '@/theme/tokens';
import { useManagement } from './ManagementProvider';
import { userRoleLabels, type Weights } from './model';

export function ManagementPage({ title, subtitle, backTo, scrollRef, children }: PropsWithChildren<{ title: string; subtitle?: string; backTo?: Href; scrollRef?: Ref<ComponentRef<typeof ScrollView>> }>) {
  const { session, ready, storageError } = useManagement();
  return <Screen edges={backTo ? undefined : ['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scrollRef} contentContainerStyle={ui.page} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
        {backTo && <EntryHeader back backTo={backTo} label="STUDYMATCH" />}
        <View style={ui.spread}><AppText variant="caption" tone="accent">STUDYMATCH / {session ? userRoleLabels[session.role].toUpperCase() : ''}</AppText><DemoModeIndicator /></View>
        <View style={ui.stackSmall}><AppText variant="title" accessibilityRole="header">{title}</AppText>{subtitle && <AppText tone="secondary">{subtitle}</AppText>}</View>
        {storageError && <Feedback message={storageError} />}
        {ready ? children : <LoadingState message="A carregar o espaço de demonstração…" />}
      </ScrollView>
    </KeyboardAvoidingView>
  </Screen>;
}

export function ManagementTabs({ admin = false }: { admin?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tabs: { name: string; label: string; icon: StudentIconName }[] = admin
    ? [{ name: 'index', label: 'Visão geral', icon: 'home' }, { name: 'users', label: 'Utilizadores', icon: 'groups' }, { name: 'catalog', label: 'Catálogo', icon: 'projects' }, { name: 'profile', label: 'Perfil', icon: 'profile' }]
    : [{ name: 'index', label: 'Início', icon: 'home' }, { name: 'projects', label: 'Projetos', icon: 'projects' }, { name: 'requests', label: 'Pedidos', icon: 'projects' }, { name: 'students', label: 'Alunos', icon: 'groups' }, { name: 'profile', label: 'Perfil', icon: 'profile' }];
  return <Tabs backBehavior="initialRoute" screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background }, tabBarActiveTintColor: colors.accentText, tabBarInactiveTintColor: colors.textSecondary, tabBarActiveBackgroundColor: colors.surfaceRaised, tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border, height: 64 + insets.bottom, paddingTop: spacing.xs, paddingBottom: Math.max(insets.bottom, spacing.xs) }, tabBarLabelStyle: { fontSize: fontSize.caption, fontWeight: fontWeight.medium } }}>
    {tabs.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label, tabBarIcon: ({ focused }) => <StudentIcon name={tab.icon} size={22} color={focused ? colors.accentText : colors.textSecondary} /> }} />)}
  </Tabs>;
}

export function Choice({ label, selected, onPress, disabled = false, checkbox = false }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean; checkbox?: boolean }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole={checkbox ? 'checkbox' : 'radio'} accessibilityLabel={label} accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [ui.choice, { backgroundColor: selected ? colors.info.background : colors.surface, borderColor: selected ? colors.primary : colors.border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}>
    <AppText variant="label" style={{ color: selected ? colors.accentText : colors.text }}>{checkbox ? `${selected ? '✓' : '+'}  ` : ''}{label}</AppText>
  </Pressable>;
}

export function Section({ title, description, children }: PropsWithChildren<{ title: string; description?: string }>) {
  return <View style={ui.stack}><View style={ui.stackSmall}><AppText variant="heading" accessibilityRole="header">{title}</AppText>{description && <AppText variant="caption" tone="secondary">{description}</AppText>}</View>{children}</View>;
}

export function Metric({ value, label }: { value: number | null; label: string }) {
  return <AppCard style={ui.metric}><AppText variant="title" tone="accent">{value ?? '—'}</AppText><AppText variant="caption" tone="secondary">{label}</AppText></AppCard>;
}

export function Feedback({ message, success = false }: { message: string | null; success?: boolean }) {
  const { colors } = useTheme();
  if (!message) return null;
  const palette = success ? colors.success : colors.warning;
  return <View style={[ui.feedback, { backgroundColor: palette.background }]}><AppText accessibilityLiveRegion="polite" variant="caption" style={{ color: palette.text }}>{message}</AppText></View>;
}

export function useFeedback() {
  const [error, setError] = useState<string | null>(null);
  function clearError() { setError(null); }
  function run(action: () => void) {
    try { action(); setError(null); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível concluir a ação.'); return false; }
  }
  return { error, run, clearError };
}

export function WeightEditor({ value, onChange }: { value: Weights; onChange?: (weights: Weights) => void }) {
  const { data } = useManagement();
  const total = Object.values(value).reduce((a, b) => a + b, 0);
  return <View style={ui.stack}>
    {data.competencies.map(({ key, title }) => onChange
      ? <AppInput key={key} label={title} value={String(value[key])} keyboardType="number-pad" selectTextOnFocus maxLength={3} onChangeText={(text) => { if (/^\d*$/.test(text)) onChange({ ...value, [key]: text === '' ? 0 : Number(text) }); }} rightAccessory={<AppText tone="secondary">%</AppText>} />
      : <View key={key} style={ui.spread}><AppText variant="label" style={ui.flex}>{title}</AppText><AppText tone="accent">{value[key]}%</AppText></View>)}
    <AppBadge label={`Total: ${total}%${total !== 100 ? ' · deve somar 100%' : ''}`} status={total === 100 ? 'success' : 'warning'} />
  </View>;
}

export function Avatar({ name }: { name: string }) {
  const { colors } = useTheme();
  return <View style={[ui.avatar, { backgroundColor: colors.surfaceRaised }]}><AppText variant="label" tone="accent">{name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('')}</AppText></View>;
}

export const newId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
export const ui = StyleSheet.create({
  page: { flexGrow: 1, gap: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.xxl },
  stack: { gap: spacing.md }, stackSmall: { gap: spacing.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }, flex: { flex: 1, minWidth: 0 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.xs },
  metric: { width: '49%', gap: spacing.xxs },
  choice: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  feedback: { borderRadius: radius.md, padding: spacing.sm },
  avatar: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
