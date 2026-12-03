import { Stack } from 'expo-router';

import { BiometricLockProvider } from '@/providers/biometric-lock';
import { colors } from '@/theme';

export default function AppLayout() {
  return (
    <BiometricLockProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          headerTitleStyle: { fontWeight: '600' },
        }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="accounts/new" options={{ headerShown: true, title: 'Nueva cuenta' }} />
        <Stack.Screen name="accounts/[id]" options={{ headerShown: true, title: 'Editar cuenta' }} />
        <Stack.Screen name="transactions/new" options={{ headerShown: true, title: 'Nuevo movimiento' }} />
        <Stack.Screen name="transactions/[id]" options={{ headerShown: true, title: 'Editar movimiento' }} />
        <Stack.Screen name="update-password" />
      </Stack>
    </BiometricLockProvider>
  );
}
