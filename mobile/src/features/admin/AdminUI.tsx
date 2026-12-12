import { type PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Tabs, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DemoModeIndicator } from '@/components/DemoModeIndicator';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppText } from '@/components/AppText';
import { EntryHeader } from '@/components/EntryHeader';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { StudentIcon, type StudentIconName } from '@/features/student/StudentIcon';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { useAdmin } from './AdminProvider';
import type { AdminResource } from './adminModel';

export function AdminPage({ title, backTo, children }: PropsWithChildren<{ title: string; backTo?: Href }>) {
  const { mode, setMode } = useAdmin();
  return <Screen edges={backTo ? undefined : ['top', 'left', 'right']}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={adminStyles.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS !== 'ios'} keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
    {backTo && <EntryHeader back backTo={backTo} label="STUDYMATCH" />}
    <View style={adminStyles.wrap}>
      <DemoModeIndicator serverData={mode === 'api'} onSwitch={__DEV__ ? () => setMode(mode === 'demo' ? 'api' : 'demo') : undefined} />
    </View>
    <AppText variant="title" accessibilityRole="header">{title}</AppText>
    {children}
  </ScrollView></KeyboardAvoidingView></Screen>;
}
export function AdminTabs() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tabs: { name: string; label: string; icon: StudentIconName }[] = [{ name: 'index', label: 'Início', icon: 'home' }, { name: 'users', label: 'Contas', icon: 'groups' }, { name: 'courses', label: 'Cadeiras', icon: 'projects' }, { name: 'profile', label: 'Perfil', icon: 'profile' }];
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.accentText, tabBarInactiveTintColor: colors.textSecondary, tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border, height: 64 + insets.bottom, paddingBottom: Math.max(insets.bottom, spacing.xs), paddingTop: spacing.xs }, sceneStyle: { backgroundColor: colors.background } }}>{tabs.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label, tabBarIcon: ({ focused }) => <StudentIcon name={tab.icon} color={focused ? colors.accentText : colors.textSecondary} size={22} /> }} />)}</Tabs>;
}
export function ResourceState<T>({ resource, empty = 'Sem dados', children }: PropsWithChildren<{ resource: AdminResource<T>; empty?: string }>) {
  const { reload } = useAdmin();
  if (resource.status === 'loading') return <LoadingState message="A consultar o servidor…" />;
  if (resource.status === 'error') return <AppCard style={adminStyles.stack}><AppText accessibilityLiveRegion="polite">{resource.error}</AppText><AppButton title="Tentar novamente" variant="outline" size="sm" onPress={reload} /></AppCard>;
  if (resource.status === 'unsupported') return <EmptyState title="Aguarda integração" description="Ainda não é possível consultar estes dados no servidor." />;
  return resource.items.length ? children : <EmptyState title={empty} description="Não existem resultados para esta seleção." />;
}
export function AdminNotice({ message, success = false }: { message?: string | null; success?: boolean }) {
  const { colors } = useTheme();
  if (!message) return null;
  return <View style={{ backgroundColor: success ? colors.success.background : colors.warning.background, padding: spacing.sm, borderRadius: radius.md }}><AppText variant="caption" style={{ color: success ? colors.success.text : colors.warning.text }} accessibilityLiveRegion="polite">{message}</AppText></View>;
}
export function AdminMetric({ value, label }: { value: number | null; label: string }) {
  return <AppCard style={{ flexGrow: 1, flexBasis: 86, gap: spacing.xs, padding: spacing.sm }}><AppText variant="title" tone="accent">{value ?? '—'}</AppText><AppText variant="caption" tone="secondary">{label}</AppText></AppCard>;
}
export function AdminAvatar({ name }: { name: string }) {
  const { colors } = useTheme();
  return <View style={{ width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.info.background, alignItems: 'center', justifyContent: 'center' }}><AppText tone="accent">{name.split(' ').slice(0, 2).map((part) => part[0]).join('')}</AppText></View>;
}
export const adminStyles = StyleSheet.create({ page: { flexGrow: 1, gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xxl }, stack: { gap: spacing.md }, copy: { gap: spacing.xxs }, row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, flex: { flex: 1, minWidth: 0 } });

export function AdminGrid({ children }: PropsWithChildren) {
  return <View style={gridStyles.grid}>{children}</View>;
}

export function AdminTile({ name, subtitle, action, code, create = false, onPress }: {
  name: string; subtitle?: string; action?: string; code?: string; create?: boolean; onPress: () => void;
}) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={action ? action + ', ' + name : name} onPress={onPress}
    style={({ pressed }) => [gridStyles.cell, { opacity: pressed ? 0.75 : 1 }]}>
    <AppCard style={[gridStyles.tile, create && { borderStyle: 'dashed', borderColor: colors.accentText }]}>
      {create || code ? <View style={[gridStyles.code, { backgroundColor: colors.surfaceRaised }]}>
        <AppText variant={create ? 'heading' : 'label'} tone="accent" numberOfLines={1}>{create ? '+' : code}</AppText>
      </View> : <AdminAvatar name={name} />}
      <AppText variant="label" style={gridStyles.center} numberOfLines={3}>{name}</AppText>
      {!!subtitle && <AppText variant="caption" tone="secondary" style={gridStyles.center} numberOfLines={2}>{subtitle}</AppText>}
      {!!action && <View style={[gridStyles.action, { borderColor: colors.border }]}>
        <AppText variant="caption" tone="accent" style={gridStyles.center}>{action}</AppText>
      </View>}
    </AppCard>
  </Pressable>;
}

const gridStyles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  cell: { width: '48.5%' },
  tile: { flex: 1, minHeight: 178, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs },
  center: { textAlign: 'center' },
  code: { maxWidth: '100%', minWidth: 48, minHeight: 42, borderRadius: radius.md, paddingHorizontal: spacing.xs, alignItems: 'center', justifyContent: 'center' },
  action: { alignSelf: 'stretch', marginTop: 'auto', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.xs },
});
