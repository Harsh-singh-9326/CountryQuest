'use client';

import { Check, Copy, Download, Share2 } from 'lucide-react';
import { useState } from 'react';
import { buildXIntentUrl, X_CHAR_LIMIT } from '../../shared/share';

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
  const [copied, setCopied] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const resolvedUrl =
    shareUrl ??
    (origin ? `${origin}${sharePath ?? ''}` : sharePath);
  const intentUrl = buildXIntentUrl(text, resolvedUrl || undefined);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <a
        href={intentUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-2 rounded-lg border border-sky-300/60 bg-sky-400 px-4 py-2 text-xs sm:text-sm font-extrabold text-slate-950 shadow-md hover:bg-sky-300 transition-colors ${
          compact ? 'px-3 py-1.5 text-xs' : ''
        }`}
        title={`Post to X (${text.length}/${X_CHAR_LIMIT} chars)`}
      >
        <Share2 className="h-4 w-4 shrink-0" />
        <span>{label}</span>
        <span className="font-mono text-[10px] text-slate-800">
          {text.length}/{X_CHAR_LIMIT}
        </span>
      </a>

      {imagePath && (
        <a
          href={imagePath}
          download="country-clash-card.png"
          className="inline-flex items-center justify-center rounded-lg border border-[#25334F] bg-[#182238] p-2 text-slate-300 hover:text-white"
          title="Download share card image (PNG)"
          aria-label="Download share card image"
        >
          <Download className="h-3.5 w-3.5" />
        </a>
      )}

      <button
        type="button"
        onClick={() => void handleCopy()}
        className="inline-flex items-center justify-center rounded-lg border border-[#25334F] bg-[#182238] p-2 text-slate-300 hover:text-white"
        title="Copy share text"
        aria-label="Copy share text"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-400" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}
