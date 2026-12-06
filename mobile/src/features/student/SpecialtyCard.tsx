import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppCard } from '@/components/AppCard';
import { AppText } from '@/components/AppText';
import { AppButton } from '@/components/AppButton';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { selectCompetencyProfile } from './competencyProfile';
import { useDemoSession } from './DemoSession';
import { deriveSpecialty, specialtyLabels } from './specialty';
import { StudentIcon } from './StudentIcon';

export function SpecialtyCard({ link = true }: { link?: boolean }) {
  const { record, official } = useDemoSession();
  const router = useRouter();
  const { colors } = useTheme();
  const profile = selectCompetencyProfile(record, official?.profile, official?.student.id);
  const { primary, secondary, tied } = deriveSpecialty(profile?.scores, profile?.unknownCompetencies);
  return <AppCard style={{ gap: spacing.sm }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <StudentIcon name="profile" color={colors.accentText} size={20} />
      <AppText variant="label" accessibilityRole="header">A tua especialidade</AppText>
    </View>
    {primary ? <>
      <AppText variant="caption" tone="secondary">PRINCIPAL{secondary?.score === primary.score ? ' · EM EMPATE' : ''}</AppText>
      <AppText variant="heading" tone="accent">{specialtyLabels[primary.key]}</AppText>
      {secondary && <AppText variant="caption">Complementar · {specialtyLabels[secondary.key]}</AppText>}
      <AppText variant="caption" tone="secondary">Derivada das competências {profile?.source === 'official' ? 'do perfil oficial' : 'da autoavaliação local'}. Atualiza-se com o perfil.</AppText>
      {tied && <AppText variant="caption" tone="secondary">Há pontuações empatadas. A ordem segue as seis competências: Programação, Matemática, Dados, Design, Comunicação e Organização; não indica superioridade.</AppText>}
    </> : <AppText tone="secondary">A tua especialidade será identificada quando completares o teu perfil.</AppText>}
    {link && <AppButton title="Ver as seis competências" size="sm" variant="secondary" onPress={() => router.push('/student/competencies')} />}
  </AppCard>;
}
