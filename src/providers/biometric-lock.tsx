import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert, AppState, Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import { colors, fontSize, radius, spacing } from '@/theme';

const PREFERENCE_KEY = 'biometric-lock-enabled';
/** Tiempo en segundo plano tras el cual la app se vuelve a bloquear. */
const LOCK_AFTER_MS = 30_000;

type BiometricContextValue = {
  /** El dispositivo tiene huella o Face ID configurados. */
  isAvailable: boolean;
  isEnabled: boolean;
  /** Activa o desactiva el bloqueo. Activarlo pide la huella primero. */
  setEnabled: (enabled: boolean) => Promise<void>;
};

const BiometricContext = createContext<BiometricContextValue>({
  isAvailable: false,
  isEnabled: false,
  setEnabled: async () => {},
});

async function authenticate(promptMessage: string) {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Cancelar',
    promptSubtitle: 'Usa tu huella o el bloqueo de pantalla',
  });
  return result.success;
}

export function BiometricLockProvider({ children }: { children: ReactNode }) {
  const isNative = Platform.OS !== 'web';
  const [isReady, setIsReady] = useState(!isNative);
  const [isAvailable, setIsAvailable] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    if (await authenticate('Desbloquea tus finanzas')) setIsLocked(false);
  }, []);

  const setEnabled = useCallback(async (enabled: boolean) => {
    if (enabled && !(await authenticate('Confirma para activar el desbloqueo'))) return;
    await AsyncStorage.setItem(PREFERENCE_KEY, enabled ? 'true' : 'false');
    setIsEnabled(enabled);
  }, []);

  // Al abrir la app: leer la preferencia y bloquear si está activa
  useEffect(() => {
    if (!isNative) return;
    let cancelled = false;

    (async () => {
      const [hasHardware, isEnrolled, saved] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
        AsyncStorage.getItem(PREFERENCE_KEY),
      ]);
      if (cancelled) return;

      const available = hasHardware && isEnrolled;
      const enabled = available && saved === 'true';
      setIsAvailable(available);
      setIsEnabled(enabled);
      setIsLocked(enabled);
      setIsReady(true);

      if (enabled) {
        unlock();
      } else if (available && saved === null) {
        // Preguntar una sola vez
        Alert.alert(
          'Desbloqueo con huella',
          '¿Quieres proteger la app con tu huella o el bloqueo de pantalla?',
          [
            { text: 'Ahora no', style: 'cancel', onPress: () => setEnabled(false) },
            { text: 'Activar', onPress: () => setEnabled(true) },
          ]
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isNative, unlock, setEnabled]);

  // Volver a bloquear si la app estuvo un rato en segundo plano
  useEffect(() => {
    if (!isNative || !isEnabled) return;

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundAt.current = Date.now();
      } else if (state === 'active' && backgroundAt.current !== null) {
        const elapsed = Date.now() - backgroundAt.current;
        backgroundAt.current = null;
        if (elapsed > LOCK_AFTER_MS) {
          setIsLocked(true);
          unlock();
        }
      }
    });
    return () => subscription.remove();
  }, [isNative, isEnabled, unlock]);

  return (
    <BiometricContext.Provider value={{ isAvailable, isEnabled, setEnabled }}>
      {/* Hasta saber si hay que bloquear no se muestra nada, para no dejar ver datos */}
      {isReady && children}
      {(!isReady || isLocked) && <LockScreen onUnlock={unlock} showActions={isReady} />}
    </BiometricContext.Provider>
  );
}

function LockScreen({ onUnlock, showActions }: { onUnlock: () => void; showActions: boolean }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.icon}>
        <Ionicons name="finger-print" size={44} color={colors.primary} />
      </View>
      <Text style={styles.title}>App bloqueada</Text>
      <Text style={styles.subtitle}>Usa tu huella para ver tus finanzas.</Text>
      {showActions && (
        <View style={styles.actions}>
          <Button title="Desbloquear" onPress={onUnlock} />
          <Button title="Cerrar sesión" variant="ghost" onPress={() => supabase.auth.signOut()} />
        </View>
      )}
    </View>
  );
}

export function useBiometricLock() {
  return useContext(BiometricContext);
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  icon: {
    width: 88,
    height: 88,
    borderRadius: radius.full,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.title,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: fontSize.body,
    textAlign: 'center',
  },
  actions: {
    alignSelf: 'stretch',
    maxWidth: 360,
    width: '100%',
    marginHorizontal: 'auto',
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
});
