import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Convierte el nombre guardado en la base de datos en un ícono válido. */
export function toIconName(name: string | null | undefined, fallback: IconName = 'ellipse'): IconName {
  return name && name in Ionicons.glyphMap ? (name as IconName) : fallback;
}
