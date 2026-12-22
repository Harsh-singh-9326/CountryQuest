'use client';

import { useMemo } from 'react';
import { getEmoteById } from '../../shared/emotes';
import { getGlobiEmoteInnerSvg } from './globi-svg-builder';

const ANIM_CLASS_MAP: Record<string, string> = {
  'globi-facepalm': 'globi-anim-facepalm',
  'globi-flip-map': 'globi-anim-flip-map',
  'globi-dizzy': 'globi-anim-dizzy',
  'globi-blush': 'globi-anim-blush',
  'globi-shades': 'globi-anim-shades',
  'globi-brain-bounce': 'globi-anim-brain-bounce',
  'globi-laugh': 'globi-anim-laugh',
  'globi-shock': 'globi-anim-shock',
  'globi-squint': 'globi-anim-squint',
  'globi-reach': 'globi-anim-reach',
  'globi-spin-finger': 'globi-anim-spin-finger',
  'globi-cry': 'globi-anim-cry',
  'globi-trophy': 'globi-anim-trophy',
  'globi-salute': 'globi-anim-salute',
  'globi-explode': 'globi-anim-explode',
  'globi-wave': 'globi-anim-wave',
  'globi-pop-blaster': 'globi-anim-shock',
  'globi-bob': 'globi-anim-blush',
};

interface GlobiEmoteProps {
  emoteId: string;
  size?: number;
  animate?: boolean;
  className?: string;
}

export function GlobiEmote({
  emoteId,
  size = 64,
  animate = true,
  className = '',
}: GlobiEmoteProps) {
  const emote = getEmoteById(emoteId);
  const animClass =
    animate && emote ? ANIM_CLASS_MAP[emote.animationKey] ?? '' : '';

  // Namespace SVG gradient/clipPath IDs per instance so multiple emotes on screen never collide
  const innerMarkup = useMemo(() => {
    const raw = getGlobiEmoteInnerSvg(emoteId);
    const uid = emoteId.replace(/[^a-z0-9]/gi, '');
    return raw
      .replaceAll('id="globiOcean"', `id="globiOcean_${uid}"`)
      .replaceAll('url(#globiOcean)', `url(#globiOcean_${uid})`)
      .replaceAll('id="globiClip"', `id="globiClip_${uid}"`)
      .replaceAll('url(#globiClip)', `url(#globiClip_${uid})`);
  }, [emoteId]);

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={`select-none ${animClass} ${className}`}
      role="img"
      aria-label={emote ? `${emote.name} — ${emote.meaning}` : 'Globi emote'}
      dangerouslySetInnerHTML={{ __html: innerMarkup }}
    />
  );
}
