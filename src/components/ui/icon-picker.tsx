import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '@/components/ui/icon';
import { colors, fontSize, radius, spacing } from '@/theme';

/** Íconos disponibles para las categorías, agrupados por tema. */
export const CATEGORY_ICONS: readonly IconName[] = [
  'cart', 'basket', 'restaurant', 'fast-food', 'cafe', 'pizza', 'ice-cream', 'beer', 'wine',
  'bus', 'car', 'car-sport', 'bicycle', 'airplane', 'train', 'boat',
  'home', 'bed', 'flash', 'water', 'flame', 'wifi', 'phone-portrait', 'tv',
  'medkit', 'medical', 'fitness', 'barbell', 'heart',
  'school', 'book', 'library', 'game-controller', 'film', 'musical-notes', 'ticket', 'football',
  'shirt', 'bag-handle', 'cut', 'sparkles', 'color-palette', 'diamond', 'rose',
  'repeat', 'paw', 'gift', 'people', 'person', 'happy', 'leaf', 'flower', 'umbrella', 'globe',
  'briefcase', 'storefront', 'laptop', 'trending-up', 'cash', 'card', 'wallet',
  'construct', 'hammer', 'build', 'shield-checkmark', 'calculator', 'document-text', 'receipt',
  'pricetag', 'add-circle', 'ellipsis-horizontal',
];

/** Íconos para las metas de ahorro. */
export const GOAL_ICONS: readonly IconName[] = [
  'trophy', 'flag', 'star', 'rocket', 'airplane', 'globe', 'umbrella', 'home', 'bed', 'car', 'bicycle',
  'laptop', 'phone-portrait', 'game-controller', 'camera', 'school', 'book', 'briefcase', 'storefront',
  'heart', 'people', 'gift', 'diamond', 'ribbon', 'paw', 'medkit', 'shield-checkmark', 'trending-up',
  'cash', 'wallet', 'musical-notes', 'shirt', 'sparkles', 'construct',
];

/** Nombre en español de cada ícono, para lectores de pantalla. */
const ICON_NAMES: Partial<Record<IconName, string>> = {
  'cart': 'Carrito',
  'basket': 'Canasta',
  'restaurant': 'Restaurante',
  'fast-food': 'Comida rápida',
  'cafe': 'Café',
  'pizza': 'Pizza',
  'ice-cream': 'Helado',
  'beer': 'Cerveza',
  'wine': 'Vino',
  'bus': 'Bus',
  'car': 'Carro',
  'car-sport': 'Carro deportivo',
  'bicycle': 'Bicicleta',
  'airplane': 'Avión',
  'train': 'Tren',
  'boat': 'Barco',
  'home': 'Casa',
  'bed': 'Cama',
  'flash': 'Energía',
  'water': 'Agua',
  'flame': 'Gas',
  'wifi': 'Internet',
  'phone-portrait': 'Celular',
  'tv': 'Televisión',
  'medkit': 'Botiquín',
  'medical': 'Médico',
  'fitness': 'Salud del corazón',
  'barbell': 'Pesas',
  'heart': 'Corazón',
  'school': 'Estudio',
  'book': 'Libro',
  'library': 'Biblioteca',
  'game-controller': 'Videojuegos',
  'film': 'Cine',
  'musical-notes': 'Música',
  'ticket': 'Boleta',
  'football': 'Fútbol',
  'shirt': 'Ropa',
  'bag-handle': 'Bolsa de compras',
  'cut': 'Peluquería',
  'sparkles': 'Belleza',
  'color-palette': 'Arte',
  'diamond': 'Joyas',
  'rose': 'Flores',
  'repeat': 'Suscripción',
  'paw': 'Mascotas',
  'gift': 'Regalo',
  'people': 'Familia',
  'person': 'Persona',
  'happy': 'Diversión',
  'leaf': 'Naturaleza',
  'flower': 'Jardín',
  'umbrella': 'Seguros',
  'globe': 'Viajes',
  'briefcase': 'Trabajo',
  'storefront': 'Negocio',
  'laptop': 'Computador',
  'trending-up': 'Inversiones',
  'cash': 'Efectivo',
  'card': 'Tarjeta',
  'wallet': 'Billetera',
  'construct': 'Reparaciones',
  'hammer': 'Herramientas',
  'build': 'Mantenimiento',
  'shield-checkmark': 'Protección',
  'calculator': 'Impuestos',
  'document-text': 'Documentos',
  'receipt': 'Factura',
  'pricetag': 'Etiqueta',
  'add-circle': 'Otros ingresos',
  'ellipsis-horizontal': 'Otros',
  'trophy': 'Trofeo',
  'flag': 'Bandera',
  'star': 'Estrella',
  'rocket': 'Cohete',
  'camera': 'Cámara',
  'ribbon': 'Premio',
};

type IconPickerProps = {
  label: string;
  value: string;
  /** Color con el que se resalta el ícono elegido. */
  color: string;
  onChange: (icon: IconName) => void;
  /** Íconos a mostrar (por defecto, los de categorías). */
  icons?: readonly IconName[];
};

export function IconPicker({ label, value, color, onChange, icons = CATEGORY_ICONS }: IconPickerProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {icons.map((icon) => {
          const selected = icon === value;
          return (
            <Pressable
              key={icon}
              onPress={() => onChange(icon)}
              accessibilityRole="radio"
              accessibilityLabel={ICON_NAMES[icon] ?? icon}
              accessibilityState={{ checked: selected }}
              style={({ pressed }) => [
                styles.item,
                selected && { backgroundColor: `${color}22`, borderColor: color },
                pressed && styles.pressed,
              ]}>
              <Ionicons name={icon} size={22} color={selected ? color : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  item: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
