'use client';

import dynamic from 'next/dynamic';
import { SvgWorldMap } from './SvgWorldMap';
import type { WorldMapPickerProps } from './WorldMapPicker';

export const WorldMapPicker = dynamic<WorldMapPickerProps>(
  () => import('./WorldMapPicker').then((m) => m.WorldMapPicker).catch(() => SvgWorldMap),
  { ssr: false, loading: () => <p role="status">Loading map…</p> },
);
