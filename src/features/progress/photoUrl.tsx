import { useEffect, useRef } from 'react';

/**
 * A stored JPEG shown from its bytes. The object URL is made and revoked inside the effect, so
 * React's development double-run never leaves a revoked URL on screen.
 */
export function PhotoImg({
  bytes,
  alt,
  className,
}: {
  bytes: ArrayBuffer;
  alt: string;
  className?: string;
}) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    if (img.current) img.current.src = u;
    return () => URL.revokeObjectURL(u);
  }, [bytes]);
  return <img ref={img} alt={alt} className={className} />;
}
