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
import { StudentIcon, type StudentIconName } from './StudentIcon';
import type { Competency } from './questionnaire';

const specialtyIcons: Record<Competency, StudentIconName> = {
  PROGRAMMING: 'code',
  MATHEMATICS_AND_LOGIC: 'strategy',
  DATABASES: 'database',
  DESIGN_AND_UX: 'design',
  COMMUNICATION: 'message',
  ORGANISATION_AND_LEADERSHIP: 'coordination',
};

export function SpecialtyCard({ link = true }: { link?: boolean }) {
  const { record, official } = useDemoSession();
  const router = useRouter();
  const { colors } = useTheme();
  const profile = selectCompetencyProfile(record, official?.profile, official?.student.id);
  const { primary, secondary, tied } = deriveSpecialty(profile?.scores, profile?.unknownCompetencies);
  return <AppCard style={{ gap: spacing.sm }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <StudentIcon name={primary ? specialtyIcons[primary.key] : 'profile'} color={colors.accentText} size={20} />
      <AppText variant="label" accessibilityRole="header">A tua especialidade</AppText>
    </View>
    {primary ? <>
      <AppText variant="caption" tone="secondary">PRINCIPAL{secondary?.score === primary.score ? ' · EM EMPATE' : ''}</AppText>
      <AppText variant="heading" tone="accent">{specialtyLabels[primary.key]}</AppText>
      {secondary && <AppText variant="caption">Complementar · {specialtyLabels[secondary.key]}</AppText>}
      <AppText variant="caption" tone="secondary">Identificada a partir do teu perfil de competências.</AppText>
      {tied && <AppText variant="caption" tone="secondary">Há pontuações empatadas. A ordem das competências determina a apresentação.</AppText>}
    </> : <AppText tone="secondary">A tua especialidade será identificada quando completares o teu perfil.</AppText>}
    {link && <AppButton title="Ver as seis competências" size="sm" variant="secondary" onPress={() => router.push('/student/competencies')} />}
  </AppCard>;
}
