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
        }}
      />
    </BiometricLockProvider>
  );
}
