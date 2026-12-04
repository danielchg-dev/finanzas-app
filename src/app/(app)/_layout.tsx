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
        <Stack.Screen name="categories/index" options={{ headerShown: true, title: 'Categorías' }} />
        <Stack.Screen name="categories/new" options={{ headerShown: true, title: 'Nueva categoría' }} />
        <Stack.Screen name="categories/[id]" options={{ headerShown: true, title: 'Editar categoría' }} />
        <Stack.Screen name="budgets/new" options={{ headerShown: true, title: 'Nuevo presupuesto' }} />
        <Stack.Screen name="budgets/[id]" options={{ headerShown: true, title: 'Editar presupuesto' }} />
        <Stack.Screen name="recurring/index" options={{ headerShown: true, title: 'Pagos recurrentes' }} />
        <Stack.Screen name="recurring/new" options={{ headerShown: true, title: 'Nuevo pago recurrente' }} />
        <Stack.Screen name="recurring/[id]" options={{ headerShown: true, title: 'Pago recurrente' }} />
        <Stack.Screen name="goals/index" options={{ headerShown: true, title: 'Metas de ahorro' }} />
        <Stack.Screen name="goals/new" options={{ headerShown: true, title: 'Nueva meta' }} />
        <Stack.Screen name="goals/[id]" options={{ headerShown: true, title: 'Meta' }} />
        <Stack.Screen name="goals/contribute" options={{ headerShown: true, title: 'Aportar a la meta' }} />
        <Stack.Screen name="debts/index" options={{ headerShown: true, title: 'Deudas y préstamos' }} />
        <Stack.Screen name="debts/new" options={{ headerShown: true, title: 'Nueva deuda' }} />
        <Stack.Screen name="debts/[id]" options={{ headerShown: true, title: 'Deuda' }} />
        <Stack.Screen name="debts/payment" options={{ headerShown: true, title: 'Abonar' }} />
        <Stack.Screen name="trips/index" options={{ headerShown: true, title: 'Viajes' }} />
        <Stack.Screen name="trips/new" options={{ headerShown: true, title: 'Nuevo viaje' }} />
        <Stack.Screen name="trips/[id]" options={{ headerShown: true, title: 'Viaje' }} />
        <Stack.Screen name="trips/expense" options={{ headerShown: true, title: 'Gasto del viaje' }} />
        <Stack.Screen name="trips/settle" options={{ headerShown: true, title: 'Saldar cuentas' }} />
        <Stack.Screen name="import/index" options={{ headerShown: true, title: 'Importar movimientos' }} />
        <Stack.Screen name="ai/assistant" options={{ headerShown: true, title: 'Asistente' }} />
        <Stack.Screen name="ai/summary" options={{ headerShown: true, title: 'Resumen y consejos' }} />
        <Stack.Screen name="update-password" />
      </Stack>
    </BiometricLockProvider>
  );
}
