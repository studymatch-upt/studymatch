import { Stack } from 'expo-router';
import { AdminProvider } from '@/features/admin/AdminProvider';
import { useTheme } from '@/theme/ThemeProvider';
export default function Layout() {
  const { colors } = useTheme();
  return <AdminProvider><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} /></AdminProvider>;
}
