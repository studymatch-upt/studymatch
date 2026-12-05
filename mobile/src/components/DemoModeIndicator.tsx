import { Alert, Pressable } from 'react-native';
import { AppBadge } from './AppBadge';

export function DemoModeIndicator({ serverData = false, onSwitch }: {
  serverData?: boolean;
  onSwitch?: () => void;
}) {
  const [label, message] = serverData
    ? ['Consulta ao servidor', 'Os dados são consultados no servidor. A conta desta sessão é demonstrativa.']
    : ['Modo demonstração', 'Os dados são fictícios. As alterações ficam em memória, sem gravação no servidor. A integração real é independente desta demonstração.'];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Abre informação sobre os dados desta sessão"
      hitSlop={8}
      onPress={() => Alert.alert(label, message, onSwitch ? [
        { text: 'Fechar', style: 'cancel' },
        { text: serverData ? 'Usar dados de exemplo' : 'Consultar servidor', onPress: onSwitch },
      ] : [{ text: 'Fechar' }])}
    >
      <AppBadge label={label} status="info" />
    </Pressable>
  );
}
