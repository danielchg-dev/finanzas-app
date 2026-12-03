import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import type { IconName } from '@/components/ui/icon';
import { radius } from '@/theme';

type IconBadgeProps = {
  icon: IconName;
  color: string;
  size?: number;
};

/** Ícono dentro de un círculo con el color de la cuenta o categoría. */
export function IconBadge({ icon, color, size = 40 }: IconBadgeProps) {
  return (
    <View
      style={[
        styles.badge,
        // Mismo color con 13 % de opacidad para el fondo
        { width: size, height: size, backgroundColor: `${color}22` },
      ]}>
      <Ionicons name={icon} size={size * 0.5} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
