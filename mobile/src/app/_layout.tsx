import { AdminProvider } from '@/features/admin/AdminProvider';
import { ManagementProvider, useManagement } from '@/features/management/ManagementProvider';
import { TeacherPreviewProvider } from '@/features/management/TeacherPreviewProvider';
import { Stack } from 'expo-router';

import { ThemeProvider } from '@/theme/ThemeProvider';
import { DemoSessionProvider, useDemoSession } from '@/features/student/DemoSession';
import { AdminSessionProvider, useAdminSession } from '@/features/admin/AdminSession';

function Navigation() {
  const { studentActive } = useDemoSession();
  const { session } = useAdminSession();
  const { session: teacher } = useManagement();
  const home = session ? '/admin' : teacher ? '/teacher' : studentActive ? '/student' : '/';
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!studentActive && !session && !teacher} redirectTo={home}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="demo" />
      </Stack.Protected>
      <Stack.Protected guard={studentActive && !session && !teacher} redirectTo={home}>
        <Stack.Screen name="student" />
      </Stack.Protected>
      <Stack.Protected guard={__DEV__ && !!session && !studentActive} redirectTo={home}>
        <Stack.Screen name="admin" />
      </Stack.Protected>
      <Stack.Protected guard={__DEV__ && !!teacher && !session && !studentActive} redirectTo={home}><Stack.Screen name="teacher" /></Stack.Protected>
      <Stack.Protected guard={__DEV__ && !studentActive && !session} redirectTo={home}>
        <Stack.Screen name="official-projects" />
        <Stack.Screen name="official-project/new" />
        <Stack.Screen name="official-project/[id]" />
      </Stack.Protected>
      <Stack.Screen name="design-system" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <DemoSessionProvider>
        <AdminSessionProvider><AdminProvider><ManagementProvider><TeacherPreviewProvider><Navigation /></TeacherPreviewProvider></ManagementProvider></AdminProvider></AdminSessionProvider>
      </DemoSessionProvider>
    </ThemeProvider>
  );
}
