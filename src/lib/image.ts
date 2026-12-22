/** Long edge of stored progress photos (PWA_EDITION: compressed JPEG, 1080 px, ~150 KB). */
export const PHOTO_LONG_EDGE = 1080;
const JPEG_QUALITY = 0.8;

/** Size that fits the long edge into `max` px, keeping the shape; never upscales. */
export function fitLongEdge(
  width: number,
  height: number,
  max = PHOTO_LONG_EDGE,
): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

/**
 * Turn a picked or captured photo into a 1080 px JPEG held as an ArrayBuffer (IndexedDB on older
 * iOS Safari can't keep Blobs). Orientation from the camera is applied by createImageBitmap.
 */
export async function compressPhoto(
  file: Blob,
): Promise<{ bytes: ArrayBuffer; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const size = fitLongEdge(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not available');
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Could not compress the photo'))),
        'image/jpeg',
        JPEG_QUALITY,
      ),
    );
    return { bytes: await blob.arrayBuffer(), ...size };
  } finally {
    bitmap.close();
  }
}
