import { Stack } from 'expo-router';

import { ThemeProvider } from '@/theme/ThemeProvider';
import { DemoSessionProvider, useDemoSession } from '@/features/student/DemoSession';
import { AdminSessionProvider, useAdminSession } from '@/features/admin/AdminSession';

function Navigation() {
  const { studentActive } = useDemoSession();
  const { session } = useAdminSession();
  const home = session ? '/admin' : studentActive ? '/student' : '/';
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!studentActive && !session} redirectTo={home}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="demo" />
      </Stack.Protected>
      <Stack.Protected guard={studentActive && !session} redirectTo={home}>
        <Stack.Screen name="student" />
      </Stack.Protected>
      <Stack.Protected guard={__DEV__ && !!session && !studentActive} redirectTo={home}>
        <Stack.Screen name="admin" />
      </Stack.Protected>
      <Stack.Screen name="design-system" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <DemoSessionProvider>
        <AdminSessionProvider><Navigation /></AdminSessionProvider>
      </DemoSessionProvider>
    </ThemeProvider>
  );
}
