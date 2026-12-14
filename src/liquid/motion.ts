import { Animated, Easing } from 'react-native';

/**
 * 0.7: one place for how sheets, folders and menus open. Faster springs than 0.6,
 * and with Reduce motion on, a short fade with no bounce.
 */
export function openWith(value: Animated.Value, reduceMotion: boolean, kind: 'folder' | 'menu' = 'folder') {
  if (reduceMotion) {
    return Animated.timing(value, { toValue: 1, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true });
  }
  return Animated.spring(value, {
    toValue: 1,
    useNativeDriver: true,
    speed: kind === 'menu' ? 28 : 24,
    bounciness: kind === 'menu' ? 5 : 3,
  });
}
