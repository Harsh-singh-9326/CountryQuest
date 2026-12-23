'use client';

import { Check, Copy, Download, Image as ImageIcon, Share2 } from 'lucide-react';
import { useState } from 'react';
import {
  buildXIntentUrl,
  countXWeightedChars,
  isPublicShareUrl,
  truncateToLimit,
  X_CHAR_LIMIT,
  X_URL_RESERVED_CHARS,
} from '../../shared/share';

interface ShareOnXButtonProps {
  text: string;
  shareUrl?: string;
  sharePath?: string;
  imagePath?: string;
  label?: string;
  compact?: boolean;
}

export function ShareOnXButton({
  text,
  shareUrl,
  sharePath,
  imagePath,
  label = 'Share on X',
  compact = false,
}: ShareOnXButtonProps) {
  const [copiedText, setCopiedText] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);
  const [imgNote, setImgNote] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const candidateUrl = shareUrl ?? (origin ? `${origin}${sharePath ?? ''}` : sharePath);
  const hasPublicCardUrl = isPublicShareUrl(candidateUrl);
  const intentUrl = buildXIntentUrl(text, candidateUrl || undefined);
  const maxTextChars = hasPublicCardUrl ? X_CHAR_LIMIT - X_URL_RESERVED_CHARS : X_CHAR_LIMIT;
  const trimmedText = truncateToLimit(text, maxTextChars);
  const effectiveXChars = Math.min(
    X_CHAR_LIMIT,
    countXWeightedChars(trimmedText) + (hasPublicCardUrl ? 24 : 0),
  );

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(trimmedText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleCopyImage = async () => {
    if (!imagePath) return;
    setImgNote(null);
    try {
      const res = await fetch(imagePath);
      const blob = await res.blob();
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedImg(true);
        setImgNote('Card copied — paste directly into your X post!');
        setTimeout(() => {
          setCopiedImg(false);
          setImgNote(null);
        }, 3000);
        return;
      }
      // Fallback: trigger PNG download
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = 'country-clash-card.png';
      a.click();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setImgNote('Use Download PNG button to attach your card image.');
    }
  };

  return (
    <div className="inline-flex flex-col items-center sm:items-start gap-1">
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <a
          href={intentUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-2 rounded-lg border border-sky-300/60 bg-sky-400 px-4 py-2 text-xs sm:text-sm font-extrabold text-slate-950 shadow-md hover:bg-sky-300 transition-colors whitespace-nowrap ${
            compact ? 'px-3 py-1.5 text-xs' : ''
          }`}
          title={
            hasPublicCardUrl
              ? `Post to X with preview card (${effectiveXChars}/${X_CHAR_LIMIT} chars)`
              : `Post to X (${effectiveXChars}/${X_CHAR_LIMIT} chars). Use Copy Image to attach the PNG on local/IP hosts.`
          }
        >
          <Share2 className="h-4 w-4 shrink-0" />
          <span>{label}</span>
          <span className="font-mono text-[10px] text-slate-800">
            {effectiveXChars}/{X_CHAR_LIMIT}
          </span>
        </a>

        {imagePath && (
          <>
            <button
              type="button"
              onClick={() => void handleCopyImage()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#25334F] bg-[#182238] px-2.5 py-2 text-xs font-semibold text-slate-200 hover:text-white whitespace-nowrap"
              title="Copy share card PNG to paste into X"
              aria-label="Copy share card image"
            >
              {copiedImg ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <ImageIcon className="h-3.5 w-3.5 text-sky-300" />
              )}
              {!compact && <span>{copiedImg ? 'Copied!' : 'Copy Card'}</span>}
            </button>
            <a
              href={imagePath}
              download="country-clash-card.png"
              className="inline-flex items-center justify-center rounded-lg border border-[#25334F] bg-[#182238] p-2 text-slate-300 hover:text-white"
              title="Download share card image (PNG)"
              aria-label="Download share card image"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          </>
        )}

        <button
          type="button"
          onClick={() => void handleCopyText()}
          className="inline-flex items-center justify-center rounded-lg border border-[#25334F] bg-[#182238] p-2 text-slate-300 hover:text-white"
          title="Copy share text"
          aria-label="Copy share text"
        >
          {copiedText ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
      {imgNote && <span className="text-[11px] font-medium text-emerald-300">{imgNote}</span>}
    </div>
  );
}
