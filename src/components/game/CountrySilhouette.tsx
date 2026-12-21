'use client';

import { useMemo } from 'react';
import type { SilhouetteGeometry } from '../../shared/types';

export function CountrySilhouette({
  silhouette,
  className = '',
}: {
  silhouette: SilhouetteGeometry;
  className?: string;
}) {
  const pathData = useMemo(() => {
    const [minLng, minLat, maxLng, maxLat] = silhouette.bbox;
    const midLat = (minLat + maxLat) / 2;
    const cosLat = Math.max(0.25, Math.cos((midLat * Math.PI) / 180));

    const widthGeo = Math.max(0.01, (maxLng - minLng) * cosLat);
    const heightGeo = Math.max(0.01, maxLat - minLat);

    const viewW = 400;
    const viewH = 280;
    const padding = 28;
    const availW = viewW - padding * 2;
    const availH = viewH - padding * 2;

    const scale = Math.min(availW / widthGeo, availH / heightGeo);
    const drawnW = widthGeo * scale;
    const drawnH = heightGeo * scale;
    const offsetX = (viewW - drawnW) / 2;
    const offsetY = (viewH - drawnH) / 2;

    const project = (lng: number, lat: number): [number, number] => {
      const x = offsetX + (lng - minLng) * cosLat * scale;
      const y = offsetY + (maxLat - lat) * scale;
      return [Number(x.toFixed(2)), Number(y.toFixed(2))];
    };

    const polygons: number[][][][] =
      silhouette.type === 'Polygon'
        ? [silhouette.coordinates as number[][][]]
        : (silhouette.coordinates as number[][][][]);

    const parts: string[] = [];
    for (const poly of polygons) {
      for (const ring of poly) {
        if (ring.length === 0) continue;
        const cmds: string[] = [];
        for (let i = 0; i < ring.length; i++) {
          const [px, py] = project(ring[i][0], ring[i][1]);
          cmds.push(`${i === 0 ? 'M' : 'L'}${px},${py}`);
        }
        cmds.push('Z');
        parts.push(cmds.join(''));
      }
    }

    return parts.join(' ');
  }, [silhouette]);

  return (
    <div
      className={`relative flex items-center justify-center rounded-xl border border-[#25334F] bg-[#080F1C] p-3 ${className}`}
    >
      <svg
        viewBox="0 0 400 280"
        className="w-full h-56 sm:h-64 md:h-72"
        role="img"
        aria-label="Country geographic silhouette"
      >
        {/* Subtle cartographic coordinate grid */}
        <defs>
          <pattern id="cc-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke="#162238"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="400" height="280" fill="url(#cc-grid)" />
        <path
          d={pathData}
          fill="#2563EB"
          fillOpacity="0.32"
          stroke="#60A5FA"
          strokeWidth="2"
          strokeLinejoin="round"
          fillRule="evenodd"
        />
      </svg>
    </div>
  );
}
