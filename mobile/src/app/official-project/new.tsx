import { useLocalSearchParams } from 'expo-router';
import { OfficialProjectForm } from '@/features/management/OfficialProjectForm';

export default function NewOfficialProject() {
  const { teacherId } = useLocalSearchParams<{ teacherId?: string }>();
  return <OfficialProjectForm key={teacherId} teacherId={teacherId ?? ''} />;
}
