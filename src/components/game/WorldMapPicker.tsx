'use client';

import { Crosshair, Minus, Plus, RotateCcw } from 'lucide-react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { SvgWorldMap } from './SvgWorldMap';

function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export interface WorldMapPickerProps {
  selectedIso3: string | null;
  onSelectCountry: (country: { iso3: string; name: string }) => void;
  disabled?: boolean;
  revealCorrectIso3?: string | null;
  revealCentroid?: [number, number] | null;
  onReadyChange?: (readyOrFallback: boolean) => void;
}

export function WorldMapPicker({
  selectedIso3,
  onSelectCountry,
  disabled = false,
  revealCorrectIso3 = null,
  revealCentroid = null,
  onReadyChange,
}: WorldMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const disabledRef = useRef(disabled);
  const onSelectRef = useRef(onSelectCountry);

  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const [territoryNotice, setTerritoryNotice] = useState<string | null>(null);
  const [countries, setCountries] = useState<{ iso3: string; name: string }[]>([]);
  const [failed, setFailed] = useState(() => !supportsWebGL());

  useEffect(() => {
    fetch('/api/countries', { cache: 'force-cache' })
      .then((r) => r.json())
      .then((d) => setCountries(d.countries ?? []))
      .catch(() => {});
  }, []);
  const [mapReady, setMapReady] = useState(false);
  const wasRevealedRef = useRef(false);

  disabledRef.current = disabled;
  onSelectRef.current = onSelectCountry;

  useEffect(() => {
    onReadyChange?.(mapReady || failed);
  }, [mapReady, failed, onReadyChange]);

  useEffect(() => {
    if (failed || !containerRef.current || mapRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: {
          version: 8,
          name: 'CountryClashDark',
          sources: {
            countries: {
              type: 'geojson',
              data: '/geo/countries.geojson',
              generateId: true,
            },
          },
          layers: [
            {
              id: 'ocean-bg',
              type: 'background',
              paint: {
                'background-color': '#111842',
              },
            },
            {
              id: 'countries-fill',
              type: 'fill',
              source: 'countries',
              paint: {
                'fill-color': [
                  'case',
                  ['boolean', ['get', 'sovereign'], false],
                  '#455898',
                  '#111B2D',
                ],
                'fill-opacity': 0.92,
              },
            },
            {
              id: 'countries-hover',
              type: 'fill',
              source: 'countries',
              filter: ['==', ['get', 'iso3'], '__NONE__'],
              paint: {
                'fill-color': '#7379dc',
                'fill-opacity': 0.85,
              },
            },
            {
              id: 'countries-selected',
              type: 'fill',
              source: 'countries',
              filter: ['==', ['get', 'iso3'], '__NONE__'],
              paint: {
                'fill-color': '#ed923d',
                'fill-opacity': 0.85,
              },
            },
            {
              id: 'countries-wrong-reveal',
              type: 'fill',
              source: 'countries',
              filter: ['==', ['get', 'iso3'], '__NONE__'],
              paint: {
                'fill-color': '#F43F5E',
                'fill-opacity': 0.85,
              },
            },
            {
              id: 'countries-correct-reveal',
              type: 'fill',
              source: 'countries',
              filter: ['==', ['get', 'iso3'], '__NONE__'],
              paint: {
                'fill-color': '#10B981',
                'fill-opacity': 0.9,
              },
            },
            {
              id: 'countries-borders',
              type: 'line',
              source: 'countries',
              paint: {
                'line-color': '#13224a',
                'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 4, 1.3],
              },
            },
            {
              id: 'countries-selected-border',
              type: 'line',
              source: 'countries',
              filter: ['==', ['get', 'iso3'], '__NONE__'],
              paint: {
                'line-color': '#93C5FD',
                'line-width': 2.2,
              },
            },
            {
              id: 'countries-correct-border',
              type: 'line',
              source: 'countries',
              filter: ['==', ['get', 'iso3'], '__NONE__'],
              paint: {
                'line-color': '#6EE7B7',
                'line-width': 2.6,
              },
            },
          ],
        },
        center: [12, 20],
        zoom: Math.max(0, Math.log2((containerRef.current?.clientWidth || 800) / 512)),
        minZoom: 0,
        maxZoom: 7,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchZoomRotate: true,
        renderWorldCopies: false,
      });
    } catch {
      setFailed(true);
      return;
    }
    map.touchZoomRotate.disableRotation();
    const timeout = setTimeout(() => setFailed(true), 12000);
    map.on('error', () => {
      if (!map.isSourceLoaded('countries')) {
        clearTimeout(timeout);
        setFailed(true);
      }
    });
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current);

    const markReadyIfLoaded = () => {
      if (map.isSourceLoaded('countries')) {
        clearTimeout(timeout);
        setFailed(false);
        setMapReady(true);
        map.resize();
      }
    };
    map.on('load', markReadyIfLoaded);
    map.on('sourcedata', (e) => {
      if (e.sourceId === 'countries') markReadyIfLoaded();
    });
    map.on('idle', markReadyIfLoaded);

    map.on('mousemove', 'countries-fill', (e) => {
      const feat = e.features?.[0];
      if (!feat) return;
      const props = feat.properties as {
        iso3?: string;
        name?: string;
        sovereign?: boolean | string;
      };
      const isSovereign = props.sovereign === true || props.sovereign === 'true';
      map.getCanvas().style.cursor = isSovereign && !disabledRef.current ? 'pointer' : 'default';
      if (isSovereign && props.iso3) {
        map.setFilter('countries-hover', ['==', ['get', 'iso3'], props.iso3]);
        setHoveredName(props.name ?? null);
      } else {
        map.setFilter('countries-hover', ['==', ['get', 'iso3'], '__NONE__']);
        setHoveredName(props.name ? `${props.name} (Territory)` : null);
      }
    });

    map.on('mouseleave', 'countries-fill', () => {
      map.getCanvas().style.cursor = '';
      map.setFilter('countries-hover', ['==', ['get', 'iso3'], '__NONE__']);
      setHoveredName(null);
    });

    map.on('click', 'countries-fill', (e) => {
      if (disabledRef.current) return;
      const feat = e.features?.[0];
      if (!feat) return;
      const props = feat.properties as {
        iso3?: string;
        name?: string;
        sovereign?: boolean | string;
      };
      const isSovereign = props.sovereign === true || props.sovereign === 'true';
      if (!isSovereign || !props.iso3 || !props.name) {
        setTerritoryNotice(
          `${props.name || 'This area'} is a non-sovereign territory and not in the sovereign country pool.`,
        );
        return;
      }
      setTerritoryNotice(null);
      onSelectRef.current({ iso3: props.iso3, name: props.name });
    });

    mapRef.current = map;

    return () => {
      clearTimeout(timeout);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [failed]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.resize();
  }, [disabled, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const filterVal = selectedIso3 ?? '__NONE__';
    map.setFilter('countries-selected', ['==', ['get', 'iso3'], filterVal]);
    map.setFilter('countries-selected-border', ['==', ['get', 'iso3'], filterVal]);
  }, [selectedIso3, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const revealVal = revealCorrectIso3 ?? '__NONE__';
    const wrongVal =
      revealCorrectIso3 && selectedIso3 && selectedIso3 !== revealCorrectIso3
        ? selectedIso3
        : '__NONE__';
    map.setFilter('countries-correct-reveal', ['==', ['get', 'iso3'], revealVal]);
    map.setFilter('countries-correct-border', ['==', ['get', 'iso3'], revealVal]);
    map.setFilter('countries-wrong-reveal', ['==', ['get', 'iso3'], wrongVal]);

    if (revealCorrectIso3 && revealCentroid) {
      wasRevealedRef.current = true;
      map.flyTo({
        center: revealCentroid,
        zoom: Math.max(map.getZoom(), 2.8),
        duration: document.documentElement.classList.contains('still') ? 0 : 600,
      });
    } else if (wasRevealedRef.current && !revealCorrectIso3) {
      // Only reset camera when transitioning out of a previous round reveal — never on country selection clicks.
      wasRevealedRef.current = false;
      setTerritoryNotice(null);
      map.jumpTo({
        center: [12, 20],
        zoom: Math.max(0, Math.log2((map.getContainer().clientWidth || 800) / 512)),
      });
    }
  }, [revealCorrectIso3, revealCentroid, selectedIso3, mapReady]);

  if (failed) {
    return (
      <SvgWorldMap
        selectedIso3={selectedIso3}
        onSelectCountry={onSelectCountry}
        disabled={disabled}
        revealCorrectIso3={revealCorrectIso3}
        revealCentroid={revealCentroid}
        onReadyChange={onReadyChange}
      />
    );
  }

  const handleResetView = () => {
    mapRef.current?.flyTo({
      center: [12, 20],
      zoom: Math.max(0, Math.log2((containerRef.current?.clientWidth || 800) / 512)),
      duration: 400,
    });
  };

  return (
    <div className="relative w-full h-[clamp(280px,49svh,570px)] rounded-xl border-2 border-[#35437c] bg-[#111842] overflow-hidden shadow-lg">
      <div ref={containerRef} className="w-full h-full" />

      {/* Map status bar top-left */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <select
          aria-label="Select country"
          className="pointer-events-auto max-w-[205px] rounded-lg bg-[#121740]/95 border border-indigo-400 px-2.5 py-2 text-sm shadow"
          value={selectedIso3 ?? ''}
          disabled={disabled}
          onChange={(e) => {
            const country = countries.find((c) => c.iso3 === e.target.value);
            if (country) {
              setTerritoryNotice(null);
              onSelectCountry(country);
            }
          }}
        >
          <option value="" disabled>
            Map or search country…
          </option>
          {countries.map((c) => (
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
          onClick={() => mapRef.current?.zoomIn({ duration: 200 })}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#35437c] bg-[#11192B]/90 text-slate-200 hover:bg-[#182238]"
          aria-label="Zoom in"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut({ duration: 200 })}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#35437c] bg-[#11192B]/90 text-slate-200 hover:bg-[#182238]"
          aria-label="Zoom out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#35437c] bg-[#11192B]/90 text-slate-200 hover:bg-[#182238]"
          aria-label="Reset map view"
          title="Reset view"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {!mapReady && (
        <div className="pointer-events-none absolute inset-x-0 inset-y-16 flex items-center justify-center bg-[#111842]/80 text-sm text-slate-300">
          <Crosshair className="mr-2 h-4 w-4 animate-spin text-blue-400" />
          Loading interactive world map…
        </div>
      )}
    </div>
  );
}
