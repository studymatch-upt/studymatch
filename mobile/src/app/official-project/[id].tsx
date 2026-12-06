import { useLocalSearchParams } from 'expo-router';
import { OfficialProjectScreen } from '@/features/management/OfficialProjectScreen';

export default function OfficialProjectRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <OfficialProjectScreen key={id} id={id} />;
}
