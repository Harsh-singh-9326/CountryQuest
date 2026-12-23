'use client';

import { useEffect, useRef, useState } from 'react';

interface GameImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackKind?: 'flag' | 'avatar' | 'art';
  fallbackSrc?: string;
  title?: string;
  width?: number;
  height?: number;
}

/**
 * Resilient image frame with subtle shimmer loading state and crisp SVG fallback.
 * Handles cached browser images (`img.complete`) cleanly so cached SVGs never flash hidden.
 */
export function GameImage({
  src,
  alt,
  className = '',
  fallbackKind = 'flag',
  fallbackSrc,
  title,
  width,
  height,
}: GameImageProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(src ? 'loading' : 'error');
  const [triedFallback, setTriedFallback] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const effectiveSrc = status === 'error' && fallbackSrc && !triedFallback ? fallbackSrc : src;

  useEffect(() => {
    setTriedFallback(false);
    if (!src) {
      setStatus('error');
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setStatus('loaded');
    } else {
      setStatus('loading');
    }
  }, [src]);

  if (!effectiveSrc || (status === 'error' && (!fallbackSrc || triedFallback))) {
    return (
      <span
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        title={title}
        className={`inline-flex items-center justify-center rounded bg-[#141b44] border border-[#3a4379] text-slate-400 shrink-0 ${className}`}
      >
        {fallbackKind === 'avatar' ? (
          <svg viewBox="0 0 24 24" className="w-3/5 h-3/5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="9" />
            <ellipse cx="12" cy="12" rx="4" ry="9" />
            <line x1="3" y1="12" x2="21" y2="12" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 18" className="w-3/5 h-3/5" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="2" y="2" width="20" height="14" rx="2" />
            <circle cx="12" cy="9" r="3" />
          </svg>
        )}
      </span>
    );
  }

  return (
    <span className={`relative inline-flex items-center justify-center overflow-hidden ${className}`}>
      {status === 'loading' && (
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#172049] via-[#25316b] to-[#172049]"
        />
      )}
      <img
        ref={imgRef}
        src={effectiveSrc}
        alt={alt}
        title={title}
        width={width}
        height={height}
        onLoad={() => setStatus('loaded')}
        onError={() => {
          if (fallbackSrc && !triedFallback) {
            setTriedFallback(true);
            setStatus('loading');
          } else {
            setStatus('error');
          }
        }}
        className={`w-full h-full object-contain transition-opacity duration-150 ${
          status === 'loaded' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  );
}
