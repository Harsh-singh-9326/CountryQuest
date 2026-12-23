'use client';
import dynamic from 'next/dynamic';
export const WorldMapPicker = dynamic(
  () => import('./WorldMapPicker').then((m) => m.WorldMapPicker),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        className="w-full h-[clamp(280px,49svh,570px)] rounded-xl border-2 border-[#35437c] bg-[#111842] flex items-center justify-center text-sm text-slate-300"
      >
        Loading interactive world map…
      </div>
    ),
  },
);
