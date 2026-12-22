'use client';
import dynamic from 'next/dynamic';
export const WorldMapPicker = dynamic(
  () => import('./WorldMapPicker').then((m) => m.WorldMapPicker),
  { ssr: false, loading: () => <p role="status">Loading map…</p> },
);
