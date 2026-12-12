import { View } from 'react-native';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppText } from './AppText';
import { spacing } from '@/theme/tokens';

export function ActionConfirmation({ title, message, confirmLabel = 'Confirmar', onConfirm, onCancel }: {
  title: string; message?: string; confirmLabel?: string; onConfirm: () => void; onCancel: () => void;
}) {
  return <AppCard style={{ gap: spacing.sm }}>
    <View accessibilityLiveRegion="polite">
      <AppText variant="label">{title}</AppText>
      {!!message && <AppText tone="secondary">{message}</AppText>}
    </View>
    <AppButton title={confirmLabel} size="sm" onPress={onConfirm} />
    <AppButton title="Cancelar" size="sm" variant="outline" onPress={onCancel} />
  </AppCard>;
}
