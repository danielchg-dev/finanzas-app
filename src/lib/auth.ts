import { AuthError } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';

export const MIN_PASSWORD_LENGTH = 8;

/** Dirección a la que vuelven los enlaces de los correos (confirmar cuenta, recuperar clave). */
export function getAuthRedirectUrl() {
  // Celular: finanzasapp://auth/callback · Web: https://<dominio>/auth/callback
  return Linking.createURL('auth/callback');
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Usa letras y números en la contraseña.';
  }
  return null;
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed: 'Aún no has confirmado tu correo. Revisa tu bandeja de entrada.',
  user_already_exists: 'Ya existe una cuenta con ese correo.',
  email_exists: 'Ya existe una cuenta con ese correo.',
  weak_password: 'La contraseña es muy débil. Usa una más larga, con letras y números.',
  same_password: 'La nueva contraseña debe ser diferente a la anterior.',
  email_address_invalid: 'Ese correo no es válido.',
  over_email_send_rate_limit: 'Se enviaron demasiados correos. Espera unos minutos e intenta de nuevo.',
  over_request_rate_limit: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
  otp_expired: 'El enlace expiró o ya fue usado. Solicita uno nuevo.',
  session_expired: 'Tu sesión expiró. Inicia sesión de nuevo.',
  email_address_not_authorized: 'Por ahora no podemos enviar correos a esa dirección. Intenta más tarde.',
  signup_disabled:'El registro de nuevas cuentas está desactivado.',
};

/** Convierte los errores de Supabase en mensajes claros en español. */
export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof AuthError && error.code && ERROR_MESSAGES[error.code]) {
    return ERROR_MESSAGES[error.code];
  }
  if (error instanceof Error && /network|fetch/i.test(error.message)) {
    return 'No hay conexión. Revisa tu internet e intenta de nuevo.';
  }
  return 'Algo salió mal. Intenta de nuevo en un momento.';
}

type AuthLinkParams = {
  accessToken?: string;
  refreshToken?: string;
  type?: string;
  errorCode?: string;
  errorDescription?: string;
};

/** Lee los datos que Supabase agrega al enlace del correo (en el # o en la consulta). */
export function parseAuthLink(url: string): AuthLinkParams {
  const [beforeHash, hash = ''] = url.split('#');
  const query = beforeHash.split('?')[1] ?? '';
  const params = new URLSearchParams(query);
  new URLSearchParams(hash).forEach((value, key) => params.set(key, value));

  return {
    accessToken: params.get('access_token') ?? undefined,
    refreshToken: params.get('refresh_token') ?? undefined,
    type: params.get('type') ?? undefined,
    errorCode: params.get('error_code') ?? undefined,
    errorDescription: params.get('error_description') ?? undefined,
  };
}
