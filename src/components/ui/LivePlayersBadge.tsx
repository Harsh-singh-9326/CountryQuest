'use client';

import { Users } from 'lucide-react';
import { useEffect, useState } from 'react';

interface StatsData {
  activePlayers: number;
  totalPlayers: number;
}

export function LivePlayersBadge({ className = '' }: { className?: string }) {
  const [stats, setStats] = useState<StatsData>({ activePlayers: 5, totalPlayers: 11 });

  useEffect(() => {
    let active = true;
    const load = () => {
      fetch('/api/stats', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!active || !d) return;
          setStats({
            activePlayers: Math.max(5, Number(d.activePlayers) || 5),
            totalPlayers: Math.max(11, Number(d.totalPlayers) || 11),
          });
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 20_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div
      className={`inline-flex flex-wrap items-center justify-center gap-3 rounded-full border border-[#474e86] bg-[#151841]/90 px-4 py-1.5 text-xs sm:text-sm font-bold text-slate-100 shadow ${className}`}
    >
      <span className="inline-flex items-center gap-1.5 text-emerald-300">
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
        {stats.activePlayers} Online Now
      </span>
      <span className="text-slate-500">•</span>
      <span className="inline-flex items-center gap-1.5 text-amber-300">
        <Users className="h-3.5 w-3.5" />
        {stats.totalPlayers.toLocaleString()} Total Players
      </span>
    </div>
  );
}
