/**
 * The box shape for one product photo: square (or the shape it had last time)
 * until the photo loads, then the photo's own shape (see vault/photoRatio).
 * Pass `onSize` to AssetImage.
 */
import { useCallback, useState } from "react";
import { knownPhotoRatio, rememberPhotoRatio } from "../vault/photoRatio";

export function usePhotoRatio(uri: string | undefined): [number, (width: number, height: number) => void] {
  const [loaded, setLoaded] = useState<{ uri: string; ratio: number } | null>(null);
  const ratio = loaded && loaded.uri === uri ? loaded.ratio : knownPhotoRatio(uri);
  const onSize = useCallback(
    (width: number, height: number) => {
      if (!uri) return;
      const r = rememberPhotoRatio(uri, width, height);
      setLoaded((prev) => (prev && prev.uri === uri && prev.ratio === r ? prev : { uri, ratio: r }));
    },
    [uri],
  );
  return [ratio, onSize];
}
