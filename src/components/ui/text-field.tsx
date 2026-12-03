import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fontSize, radius, spacing } from '@/theme';

type TextFieldProps = TextInputProps & {
  label: string;
  error?: string | null;
  /** Muestra un botón para ver u ocultar la contraseña. */
  isPassword?: boolean;
  /** Texto fijo antes del valor, por ejemplo "$". */
  prefix?: string;
  /** Explicación corta debajo del campo. */
  hint?: string;
};

export function TextField({
  label,
  error,
  isPassword = false,
  prefix,
  hint,
  style,
  ...inputProps
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputWrapper,
          focused && styles.inputFocused,
          !!error && styles.inputError,
        ]}>
        {!!prefix && <Text style={styles.prefix}>{prefix}</Text>}
        <TextInput
          placeholderTextColor={colors.textSubtle}
          selectionColor={colors.primary}
          secureTextEntry={isPassword && hidden}
          autoCapitalize={isPassword ? 'none' : inputProps.autoCapitalize}
          {...inputProps}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
          style={[styles.input, style]}
          accessibilityLabel={label}
        />
        {isPassword && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar contraseña' : 'Ocultar contraseña'}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={22} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        !!hint && <Text style={styles.hint}>{hint}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    gap: spacing.sm,
  },
  inputFocused: {
    borderColor: colors.primary,
  },
  inputError: {
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: colors.text,
    fontSize: fontSize.body,
    paddingVertical: spacing.sm,
    // En la web el borde verde del contenedor ya indica el foco
    ...(Platform.OS === 'web' ? { outlineStyle: 'solid' as const, outlineWidth: 0 } : {}),
  },
  prefix: {
    color: colors.textMuted,
    fontSize: fontSize.body,
    fontWeight: '600',
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.caption,
  },
  hint: {
    color: colors.textSubtle,
    fontSize: fontSize.caption,
    lineHeight: 18,
  },
});
