import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

export type SelectOption = { value: string; label: string };
export function AppSelect({ label, value, options, onChange, placeholder = 'Selecionar', disabled = false }: {
  label: string; value: string; options: SelectOption[]; onChange: (value: string) => void; placeholder?: string; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  return <View style={{ gap: spacing.xs }}>
    <AppText variant="label">{label}</AppText>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open, disabled }} disabled={disabled} onPress={() => setOpen(!open)} style={{ minHeight: 48, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <AppText style={{ flex: 1 }} tone={value ? 'primary' : 'secondary'}>{options.find((option) => option.value === value)?.label ?? placeholder}</AppText>
      <AppText tone="accent">{open ? '⌃' : '⌄'}</AppText>
    </Pressable>
    {open && <View style={{ borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised, borderRadius: radius.md, overflow: 'hidden' }}>
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 240 }}>
        {options.length ? options.map((option) => <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: option.value === value }} onPress={() => { onChange(option.value); setOpen(false); }} style={{ minHeight: 48, padding: spacing.sm, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <AppText tone={option.value === value ? 'accent' : 'primary'}>{option.label}{option.value === value ? ' ✓' : ''}</AppText>
        </Pressable>) : <AppText style={{ padding: spacing.md }} tone="secondary">Sem opções disponíveis.</AppText>}
      </ScrollView>
      <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={{ padding: spacing.sm, minHeight: 44 }}><AppText tone="accent">Fechar lista</AppText></Pressable>
    </View>}
  </View>;
}
