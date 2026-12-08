'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/components/ui';

/** Shows a Blob through a short-lived object URL, revoked when the image unmounts or changes. */
export function PhotoImage({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  // eslint-disable-next-line @next/next/no-img-element -- local Blob, not a remote asset
  return <img ref={ref} alt={alt} className={cn('bg-surface-2 object-cover', className)} />;
}
