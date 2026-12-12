import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppCard } from '@/components/AppCard';
import { AppText } from '@/components/AppText';
import { useTheme } from '@/theme/ThemeProvider';
import { dimensions, opacity, radius, spacing } from '@/theme/tokens';
import { StudentIcon } from './StudentIcon';
import { calendarEventStatus, localDay, monthRows, sameDay, weekFrom } from './calendarDates';
import { studentStyles } from './StudentPage';
import { agendaGroups, type AgendaEvent } from '@/features/management/sprintModel';
import { useCurrentTime } from '@/hooks/useCurrentTime';

const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const statusLabels = { pending: 'Por entregar', completed: 'Concluído', overdue: 'Em atraso' } as const;
const statusSymbols = { pending: '○', completed: '✓', overdue: '!' } as const;

export function CalendarCard({ events = [], participatingProjectIds = [], sourceAvailable = false }: { events?: AgendaEvent[]; participatingProjectIds?: string[]; sourceAvailable?: boolean }) {
  const { colors } = useTheme();
  const now = useCurrentTime();
  const today = new Date(now);
  const [selected, setSelected] = useState(() => localDay(today.getFullYear(), today.getMonth(), today.getDate()));
  const [expanded, setExpanded] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => localDay(today.getFullYear(), today.getMonth(), 1));
  const rows = expanded ? monthRows(visibleMonth.getFullYear(), visibleMonth.getMonth()) : [weekFrom(selected)];
  const participantEvents = events.filter((event) => participatingProjectIds.includes(event.projectId));
  const selectedGroups = agendaGroups(participantEvents.filter((event) => sameDay(new Date(event.at), selected)), participantEvents.map((event) => event.unitId));
  const nextGroup = agendaGroups(participantEvents.filter((event) => !event.completed && Date.parse(event.at) >= now), participantEvents.map((event) => event.unitId))[0];
  const statusColors = { pending: colors.warning.text, completed: colors.success.text, overdue: colors.error.text };

  function moveMonth(direction: number) {
    const next = localDay(visibleMonth.getFullYear(), visibleMonth.getMonth() + direction, 1);
    setVisibleMonth(next);
    setSelected(next);
  }

  function selectDay(date: Date) {
    setSelected(date);
    setVisibleMonth(localDay(date.getFullYear(), date.getMonth(), 1));
  }

  return (
    <AppCard style={styles.card}>
      <View style={studentStyles.spread}>
        <View style={studentStyles.row}>
          <StudentIcon name="calendar" color={colors.accentText} size={18} />
          <AppText variant="label" accessibilityRole="header">Calendário</AppText>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Recolher calendário' : 'Expandir calendário'} onPress={() => setExpanded((value) => !value)} hitSlop={spacing.xs} style={styles.smallAction}>
          <AppText variant="caption" tone="accent">{expanded ? 'Recolher' : 'Expandir'} {expanded ? '⌃' : '⌄'}</AppText>
        </Pressable>
      </View>
      <View style={studentStyles.spread}>
        <AppText variant="label" style={styles.month}>{visibleMonth.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })}</AppText>
        {expanded && <View style={studentStyles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" hitSlop={spacing.xs} onPress={() => moveMonth(-1)} style={styles.monthAction}><AppText tone="accent">‹</AppText></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Mês seguinte" hitSlop={spacing.xs} onPress={() => moveMonth(1)} style={styles.monthAction}><AppText tone="accent">›</AppText></Pressable>
        </View>}
      </View>
      <View style={styles.calendar}>
        <View style={styles.week}>
          {weekdays.map((name) => <View key={name} style={styles.cell}><AppText variant="caption" tone="secondary" style={styles.center}>{name}</AppText></View>)}
        </View>
        {rows.map((row, i) => <View key={`week-${i}`} style={styles.week}>
          {row.map((date, column) => {
            const active = date ? sameDay(date, selected) : false;
            const current = date ? sameDay(date, today) : false;
            const dayEvents = date ? participantEvents.filter((event) => sameDay(new Date(event.at), date)) : [];
            const statuses = [...new Set(dayEvents.map((event) => calendarEventStatus(event, now)))];
            return <View key={column} style={styles.cell}>{date && <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${date.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })}${current ? ', hoje' : ''}${dayEvents.length ? `, ${dayEvents.length} acontecimentos, ${statuses.map((status) => statusLabels[status]).join(', ')}` : ''}`}
              accessibilityState={{ selected: active }}
              onPress={() => selectDay(date)}
              style={({ pressed }) => [styles.day, active && { backgroundColor: colors.primary }, current && !active && { borderColor: colors.primaryBright, borderWidth: 1 }, pressed && styles.pressed]}
            >
              <AppText variant="caption" tone={active ? 'inverse' : 'primary'}>{date.getDate()}</AppText>
              {!!statuses.length && <View style={styles.eventMarkers} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {statuses.map((status) => <AppText key={status} style={[styles.eventMarker, { color: active ? colors.onPrimary : statusColors[status] }]}>{statusSymbols[status]}</AppText>)}
              </View>}
            </Pressable>}</View>;
          })}
        </View>)}
      </View>
      {selectedGroups.length ? selectedGroups.map((group) => <View key={group.key} style={{ gap: spacing.xxs }}><AppText variant="label">{group.projectName}</AppText>{group.events.map((event) => <AppText key={event.kind} variant="caption">{event.kind === 'delivery' ? 'Entrega' : 'Apresentação'} — {new Date(event.at).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}{event.location ? ` · ${event.location}` : ''}</AppText>)}</View>) : <AppText variant="caption" tone="secondary">{sourceAvailable ? 'Sem acontecimentos dos teus projetos nesta data.' : 'Os acontecimentos dos teus projetos estarão disponíveis quando existir integração com a API.'}</AppText>}
      {!selectedGroups.length && nextGroup && <Pressable accessibilityRole="button" onPress={() => selectDay(new Date(nextGroup.events[0].at))} style={{ gap: spacing.xxs }}>
        <AppText variant="caption" tone="accent">Próximo acontecimento ↗</AppText>
        <AppText variant="label">{nextGroup.projectName}</AppText>
        <AppText variant="caption" tone="secondary">{new Date(nextGroup.events[0].at).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short' })} · {nextGroup.events[0].kind === 'delivery' ? 'Entrega' : 'Apresentação'}</AppText>
      </Pressable>}
      <View style={styles.legend} accessibilityLabel="Legenda de entregas">
        <View style={styles.legendItem}><AppText variant="caption" style={{ color: colors.warning.text }}>○</AppText><AppText variant="caption" tone="secondary">Por entregar</AppText></View>
        <View style={styles.legendItem}><AppText variant="caption" style={{ color: colors.success.text }}>✓</AppText><AppText variant="caption" tone="secondary">Concluído</AppText></View>
        <View style={styles.legendItem}><AppText variant="caption" style={{ color: colors.error.text }}>!</AppText><AppText variant="caption" tone="secondary">Em atraso</AppText></View>
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  smallAction: { minHeight: dimensions.controlSm, justifyContent: 'center' },
  month: { textTransform: 'capitalize' },
  monthAction: { minWidth: dimensions.controlSm, minHeight: dimensions.controlSm, alignItems: 'center', justifyContent: 'center' },
  calendar: { gap: spacing.xxs },
  week: { flexDirection: 'row', width: '100%' },
  cell: { flex: 1, minWidth: 0, minHeight: 34, alignItems: 'center', justifyContent: 'center' },
  day: { minWidth: 30, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  eventMarkers: { flexDirection: 'row', gap: 1 },
  eventMarker: { fontSize: 10, lineHeight: 11 },
  center: { textAlign: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.xxs, paddingTop: spacing.xxs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  pressed: { opacity: opacity.pressed },
});
