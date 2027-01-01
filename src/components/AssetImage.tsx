/**
 * Shared asset image (META-T39) — the ONE place the expo-image config lives.
 *
 * Every asset surface (Vault grid, detail hero, verify Result) renders images
 * through this component so caching and placeholder behavior stay identical
 * app-wide:
 *
 *  - `placeholder={{ blurhash }}`: instant paint from the T38-derived hash
 *    while the real image streams in;
 *  - `cachePolicy="memory-disk"`: tiles survive relaunch and render offline;
 *  - `transition={150}`: 150 ms fade from placeholder to image;
 *  - `recyclingKey={tokenId}`: recycled FlatList cells never flash the
 *    previous asset's image.
 *
 * Photos are shown whole (`contentFit="contain"`), never cropped: a wide
 * product such as a pair of glasses lost both ends in a square crop. The
 * blurhash placeholder still fills the box. `onSize` reports the
 * loaded photo's size so a caller can shape its box to it (photoBoxRatio).
 *
 * No-image fallback keeps the current layout: the same centered cube icon the
 * pre-image cards rendered, inside whatever wrapper the caller lays out —
 * zero layout shift.
 */
import React from "react";
import type { ImageStyle, StyleProp } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme/colors";

/** Placeholder → image fade duration (ms). */
export const IMAGE_TRANSITION_MS = 150;

interface Props {
  /** Resolved image URL. Undefined renders the icon fallback unchanged. */
  uri: string | undefined;
  /** Blurhash placeholder painted while the image loads. */
  blurhash?: string;
  /** A small copy already on this phone, shown until the photo itself is there. */
  preview?: string;
  /** Token id — keeps recycled list cells from showing a stale image. */
  recyclingKey: string;
  /** Style for the loaded image (typically fill-parent). */
  style?: StyleProp<ImageStyle>;
  /** Fallback cube-icon size: 40 in grid cells, 64 on the detail hero. */
  fallbackIconSize?: number;
  /** Called with the loaded photo's width and height. */
  onSize?: (width: number, height: number) => void;
}

export function AssetImage({
  uri,
  blurhash,
  preview,
  recyclingKey,
  style,
  fallbackIconSize = 40,
  onSize,
}: Props) {
  if (!uri) {
    return (
      <Ionicons name="cube-outline" size={fallbackIconSize} color={colors.textMuted} />
    );
  }
  return (
    <Image
      source={{ uri }}
      placeholder={preview ? { uri: preview } : blurhash ? { blurhash } : undefined}
      placeholderContentFit={preview ? "contain" : "cover"}
      contentFit="contain"
      cachePolicy="memory-disk"
      transition={IMAGE_TRANSITION_MS}
      recyclingKey={recyclingKey}
      style={style}
      onLoad={onSize ? (e) => onSize(e.source.width, e.source.height) : undefined}
    />
  );
}
