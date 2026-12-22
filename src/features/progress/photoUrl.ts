import { useEffect, useMemo } from 'react';

/** An object URL for stored JPEG bytes, revoked when the component goes away. */
export function usePhotoUrl(bytes: ArrayBuffer | null | undefined): string | null {
  const url = useMemo(
    () => (bytes ? URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })) : null),
    [bytes],
  );
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return url;
}
