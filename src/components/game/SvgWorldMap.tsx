'use client';

import { Crosshair, Minus, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { WorldMapPickerProps } from './WorldMapPicker';

interface LiteCountry {
  iso3: string;
  name: string;
  sovereign: boolean;
  d: string;
}

let cachedLiteCountries: LiteCountry[] | null = null;
let inflightLitePromise: Promise<LiteCountry[]> | null = null;

function loadLiteCountries(): Promise<LiteCountry[]> {
  if (cachedLiteCountries) return Promise.resolve(cachedLiteCountries);
  if (!inflightLitePromise) {
    inflightLitePromise = fetch('/geo/countries-lite.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<LiteCountry[]>;
      })
      .then((data) => {
        cachedLiteCountries = data;
        return data;
      });
  }
  return inflightLitePromise;
}

export function SvgWorldMap({
  selectedIso3,
  onSelectCountry,
  disabled = false,
  revealCorrectIso3 = null,
  onReadyChange,
}: WorldMapPickerProps) {
  const [features, setFeatures] = useState<LiteCountry[] | null>(cachedLiteCountries);
  const [countries, setCountries] = useState<{ iso3: string; name: string }[]>([]);
  const [hoveredIso3, setHoveredIso3] = useState<string | null>(null);
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const [territoryNotice, setTerritoryNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  const [viewBox, setViewBox] = useState({ x: 0, y: 0, w: 1000, h: 500 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    vbX: number;
    vbY: number;
    moved: boolean;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    let active = true;
    loadLiteCountries()
      .then((data) => {
        if (!active) return;
        setFeatures(data);
        const list = data
          .filter((c) => c.sovereign)
          .map((c) => ({ iso3: c.iso3, name: c.name }))
          .sort((a, b) => a.name.localeCompare(b.name));
        if (list.length > 0) setCountries(list);
        onReadyChange?.(true);
      })
      .catch(() => {
        if (!active) return;
        setLoadError(true);
        onReadyChange?.(true);
      });
    fetch('/api/countries', { cache: 'force-cache' })
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d.countries) && d.countries.length > 0) {
          setCountries(d.countries);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [onReadyChange]);

  useEffect(() => {
    if (!revealCorrectIso3) setTerritoryNotice(null);
  }, [revealCorrectIso3]);

  const zoomAt = (factor: number) => {
    setViewBox((prev) => {
      const nextW = Math.max(120, Math.min(1000, prev.w * factor));
      const nextH = nextW / 2;
      const cx = prev.x + prev.w / 2;
      const cy = prev.y + prev.h / 2;
      const x = Math.max(0, Math.min(1000 - nextW, cx - nextW / 2));
      const y = Math.max(0, Math.min(500 - nextH, cy - nextH / 2));
      return { x, y, w: nextW, h: nextH };
    });
  };

  const resetView = () => setViewBox({ x: 0, y: 0, w: 1000, h: 500 });

  const sortedCountries = useMemo(() => countries, [countries]);

  return (
    <div className="relative w-full h-[clamp(280px,49svh,570px)] rounded-xl border-2 border-[#35437c] bg-[#111842] overflow-hidden shadow-lg select-none">
      {features ? (
        <svg
          ref={svgRef}
          viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
          role="img"
          aria-label="Interactive world map"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button, select')) return;
            dragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              vbX: viewBox.x,
              vbY: viewBox.y,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const drag = dragRef.current;
            const rect = svgRef.current?.getBoundingClientRect();
            if (!drag || !rect || rect.width <= 0) return;
            const dxPx = e.clientX - drag.startX;
            const dyPx = e.clientY - drag.startY;
            if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) drag.moved = true;
            if (!drag.moved) return;
            const scaleX = viewBox.w / rect.width;
            const scaleY = viewBox.h / rect.height;
            const nx = Math.max(0, Math.min(1000 - viewBox.w, drag.vbX - dxPx * scaleX));
            const ny = Math.max(0, Math.min(500 - viewBox.h, drag.vbY - dyPx * scaleY));
            setViewBox((prev) => ({ ...prev, x: nx, y: ny }));
          }}
          onPointerUp={() => {
            setTimeout(() => {
              dragRef.current = null;
            }, 0);
          }}
          onWheel={(e) => {
            e.preventDefault();
            zoomAt(e.deltaY > 0 ? 1.2 : 0.83);
          }}
        >
          <rect x="0" y="0" width="1000" height="500" fill="#111842" />
          {features.map((feat, idx) => {
            const isSelected = feat.iso3 === selectedIso3;
            const isRevealed = feat.iso3 === revealCorrectIso3;
            const isWrong = Boolean(
              revealCorrectIso3 && isSelected && feat.iso3 !== revealCorrectIso3,
            );
            const isHover = feat.iso3 === hoveredIso3 && feat.sovereign;
            const fill = isRevealed
              ? '#10B981'
              : isWrong
                ? '#F43F5E'
                : isSelected
                  ? '#ed923d'
                  : isHover
                    ? '#7379dc'
                    : feat.sovereign
                      ? '#455898'
                      : '#111B2D';
            return (
              <path
                key={`${feat.iso3}-${idx}`}
                d={feat.d}
                fill={fill}
                fillRule="evenodd"
                stroke={isRevealed ? '#6EE7B7' : isSelected ? '#93C5FD' : '#13224a'}
                strokeWidth={isRevealed || isSelected ? 1.4 : 0.55}
                vectorEffect="non-scaling-stroke"
                className={feat.sovereign && !disabled ? 'cursor-pointer transition-colors' : ''}
                onMouseEnter={() => {
                  setHoveredIso3(feat.iso3);
                  setHoveredName(feat.sovereign ? feat.name : `${feat.name} (Territory)`);
                }}
                onMouseLeave={() => {
                  setHoveredIso3(null);
                  setHoveredName(null);
                }}
                onClick={() => {
                  if (disabled || dragRef.current?.moved) return;
                  if (!feat.sovereign) {
                    setTerritoryNotice(
                      `${feat.name} is a non-sovereign territory and not in the sovereign country pool.`,
                    );
                    return;
                  }
                  setTerritoryNotice(null);
                  onSelectCountry({ iso3: feat.iso3, name: feat.name });
                }}
              />
            );
          })}
        </svg>
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-slate-300">
          {loadError ? (
            'Use the country selector above to pick your answer.'
          ) : (
            <>
              <Crosshair className="mr-2 h-4 w-4 animate-spin text-blue-400" />
              Loading interactive world map…
            </>
          )}
        </div>
      )}

      {/* Map status bar top-left */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <select
          aria-label="Select country"
          className="pointer-events-auto max-w-[205px] rounded-lg bg-[#121740]/95 border border-indigo-400 px-2.5 py-2 text-sm shadow"
          value={selectedIso3 ?? ''}
          disabled={disabled}
          onChange={(e) => {
            const country = sortedCountries.find((c) => c.iso3 === e.target.value);
            if (country) {
              setTerritoryNotice(null);
              onSelectCountry(country);
            }
          }}
        >
          <option value="" disabled>
            Map or search country…
          </option>
          {sortedCountries.map((c) => (
            <option value={c.iso3} key={c.iso3}>
              {c.name}
            </option>
          ))}
        </select>
        {hoveredName && (
          <div className="hidden sm:block rounded-md border border-[#3a4784] bg-[#0B111E]/90 px-2.5 py-1 text-xs font-semibold text-slate-100">
            {hoveredName}
          </div>
        )}
      </div>

      {/* Color Legend on reveal */}
      {revealCorrectIso3 && (
        <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-2 rounded-lg border border-[#35437c] bg-[#0B111E]/90 px-2.5 py-1 text-xs">
          <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Correct
          </span>
          {selectedIso3 && selectedIso3 !== revealCorrectIso3 && (
            <span className="inline-flex items-center gap-1 text-rose-300 font-bold">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Your pick
            </span>
          )}
        </div>
      )}

      {territoryNotice && (
        <div className="absolute bottom-3 left-3 right-14 sm:right-auto rounded-md border border-amber-500/40 bg-[#182238]/95 px-3 py-1.5 text-xs text-amber-200">
          {territoryNotice}
        </div>
      )}

      {/* Zoom & Reset Controls */}
      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => zoomAt(0.7)}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#35437c] bg-[#11192B]/90 text-slate-200 hover:bg-[#182238]"
          aria-label="Zoom in"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomAt(1.4)}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#35437c] bg-[#11192B]/90 text-slate-200 hover:bg-[#182238]"
          aria-label="Zoom out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#35437c] bg-[#11192B]/90 text-slate-200 hover:bg-[#182238]"
          aria-label="Reset map view"
          title="Reset view"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
