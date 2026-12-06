import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { monthRows } from '@/features/student/calendarDates';
import { AppButton } from './AppButton';
import { AppText } from './AppText';
import { AppSelect } from './AppSelect';

// Native calendar built from existing month helpers; no dependency or native build change.
export function DateTimeField({ label, value, onChange, dateOnly = false, fixedDay }: {
  label: string; value: string; onChange: (value: string) => void; dateOnly?: boolean; fixedDay?: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(new Date());
  const [month, setMonth] = useState(new Date());
  const options = (count: number) => Array.from({ length: count }, (_, number) => ({ value: String(number), label: String(number).padStart(2, '0') }));
  function show() {
    const date = value ? new Date(value) : new Date();
    if (fixedDay) {
      const day = new Date(fixedDay);
      date.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
    }
    setDraft(date);
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    setOpen(true);
  }
  const display = value
    ? new Date(value).toLocaleString('pt-PT', { dateStyle: fixedDay ? undefined : 'medium', timeStyle: dateOnly ? undefined : 'short' })
    : fixedDay ? 'Escolher hora' : dateOnly ? 'Escolher dia' : 'Escolher data e hora';
  return <View style={{ gap: spacing.xs }}>
    <AppText variant="label">{label}</AppText>
    <AppButton title={display} variant="outline" onPress={show} accessibilityLabel={`${label}: ${display}`} />
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <AppText variant="heading" accessibilityRole="header">{label}</AppText>
        {!fixedDay && <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}><AppButton title="‹" accessibilityLabel="Mês anterior" variant="secondary" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} /><AppText style={{ flex: 1, textAlign: 'center' }}>{month.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })}</AppText><AppButton title="›" accessibilityLabel="Mês seguinte" variant="secondary" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} /></View>
        <View style={{ flexDirection: 'row' }}>{['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((day, index) => <AppText key={index} variant="caption" style={{ flex: 1, textAlign: 'center' }}>{day}</AppText>)}</View>
        {monthRows(month.getFullYear(), month.getMonth()).map((week, row) => <View key={row} style={{ flexDirection: 'row' }}>{week.map((date, column) => <View key={column} style={{ flex: 1 }}>{date && <Pressable accessibilityRole="button" accessibilityLabel={date.toLocaleDateString('pt-PT')} accessibilityState={{ selected: date.toDateString() === draft.toDateString() }} onPress={() => { const next = new Date(draft); next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate()); setDraft(next); }} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: date.toDateString() === draft.toDateString() ? colors.primary : colors.surface }}><AppText tone={date.toDateString() === draft.toDateString() ? 'inverse' : 'primary'}>{date.getDate()}</AppText></Pressable>}</View>)}</View>)}
        </>}
        {!dateOnly && <>
        <AppText variant="caption" tone="secondary">Horário local do dispositivo.</AppText>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}><View style={{ flex: 1 }}><AppSelect label="Hora" value={String(draft.getHours())} options={options(24)} onChange={(hour) => { const next = new Date(draft); next.setHours(Number(hour)); setDraft(next); }} /></View><View style={{ flex: 1 }}><AppSelect label="Minutos" value={String(draft.getMinutes())} options={options(60)} onChange={(minute) => { const next = new Date(draft); next.setMinutes(Number(minute)); setDraft(next); }} /></View></View>
        </>}
        <AppButton title={fixedDay ? 'Confirmar hora' : dateOnly ? 'Confirmar dia' : 'Confirmar data e hora'} onPress={() => { const next = new Date(draft); next.setSeconds(0, 0); onChange(next.toISOString()); setOpen(false); }} /><AppButton title="Cancelar" variant="outline" onPress={() => setOpen(false)} />
      </ScrollView></SafeAreaView>
    </Modal>
  </View>;
}
