import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';

type ProgressBarProps = {
  /** Porcentaje (0–100 o más; se dibuja hasta 100). */
  percent: number;
  color: string;
  /** Marca vertical opcional, por ejemplo el % de aviso. */
  marker?: number;
  height?: number;
  accessibilityLabel?: string;
};

/** Barra horizontal de avance. */
export function ProgressBar({ percent, color, marker, height = 8, accessibilityLabel }: ProgressBarProps) {
  const filled = Math.max(0, Math.min(100, percent));
  return (
    <View
      style={[styles.track, { height }]}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(filled) }}>
      <View style={[styles.fill, { width: `${filled}%`, backgroundColor: color }]} />
      {marker !== undefined && marker > 0 && marker < 100 && (
        <View style={[styles.marker, { left: `${marker}%` }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    borderRadius: radius.full,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.full,
  },
  marker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
    backgroundColor: colors.textSubtle,
  },
});
