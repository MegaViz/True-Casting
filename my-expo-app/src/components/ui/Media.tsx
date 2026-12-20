import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { MediaView } from '@/api/types';
import { Play } from '@/components/icons';
import { colors, fonts } from '@/theme';
import { AppText } from '@/components/ui/AppText';

/** WebP renditions the API writes (docs/API.md, "Media variants"): 320, 720 and 1280 px wide. */
export type MediaVariant = 'w320' | 'w720' | 'w1280';

/** Best image URL for a media view (CDN variant when available). */
export function mediaUrl(
  media: MediaView | null | undefined,
  variant?: MediaVariant
): string | null {
  if (!media) return null;
  if (variant && media.variants[variant]) return media.variants[variant] ?? null;
  return media.url ?? media.posterUrl ?? null;
}

/** Remote photo with an initial fallback (avatars, logos). */
export function RemoteAvatar({
  media,
  url,
  name,
  size = 52,
  rounded,
  style,
}: {
  media?: MediaView | null;
  url?: string | null;
  name: string;
  size?: number;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const source = url ?? mediaUrl(media, 'w320');
  const r = rounded ?? size * 0.28;
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: r,
          overflow: 'hidden',
          backgroundColor: colors.ink,
        },
        styles.center,
        style,
      ]}>
      {source ? (
        <Image
          source={{ uri: source, cacheKey: media ? `${media.id}:w320` : undefined }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
          recyclingKey={media?.id}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <AppText style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: size * 0.38 }}>
          {(name.trim()[0] ?? '?').toUpperCase()}
        </AppText>
      )}
    </View>
  );
}

/** Photo tile; shows a play badge and gradient scrim for videos. */
export function MediaTile({
  media,
  height = 120,
  style,
  label,
}: {
  media: MediaView | null | undefined;
  height?: number;
  style?: StyleProp<ViewStyle>;
  label?: string;
}) {
  const video = media?.mime.startsWith('video/');
  const source = video ? media?.posterUrl : mediaUrl(media, 'w720');
  return (
    <View style={[styles.tile, { height }, style]}>
      {source ? (
        <Image
          source={{ uri: source, cacheKey: media && !video ? `${media.id}:w720` : undefined }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
          recyclingKey={media?.id}
        />
      ) : null}
      {video || label ? (
        <LinearGradient
          colors={['transparent', 'rgba(11,9,16,0.45)']}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      ) : null}
      {video ? (
        <View style={styles.play}>
          <Play size={18} color="#FFF" fill="#FFF" />
        </View>
      ) : null}
      {label ? (
        <View style={styles.label}>
          <AppText style={{ color: '#FFF', fontSize: 11, fontFamily: fonts.semibold }}>
            {label}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  tile: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(215,38,61,0.92)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    backgroundColor: 'rgba(17,17,21,0.68)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
});
