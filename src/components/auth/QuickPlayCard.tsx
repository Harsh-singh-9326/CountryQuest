'use client';

import { ArrowRight, Globe2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '../providers/AuthProvider';

interface CountryOption {
  iso2: string;
  iso3: string;
  name: string;
  flagUrl: string;
}

export function QuickPlayCard({
  title = 'Jump Straight Into Battle',
  subtitle = 'No sign-up required. Enter your name — your country flag is auto-detected.',
  ctaLabel = 'Enter Arena',
  onSuccess,
}: {
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  onSuccess?: () => void;
}) {
  const { playAsGuest } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [detected, setDetected] = useState<{
    iso2: string;
    countryName: string;
    flagUrl: string;
    source: string;
  } | null>(null);
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [selectedIso2, setSelectedIso2] = useState<string>('');
  const [changingCountry, setChangingCountry] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tz =
      typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone
        : '';
    fetch(`/api/geo/detect?tz=${encodeURIComponent(tz)}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((d) => {
        setDetected(d);
        setSelectedIso2(d.iso2 || '');
      })
      .catch(() => {});

    fetch('/api/countries', { cache: 'force-cache' })
      .then((res) => res.json())
      .then((d) => setCountries(d.countries ?? []))
      .catch(() => {});
  }, []);

  const activeCountry =
    countries.find((c) => c.iso2 === selectedIso2) ??
    (detected
      ? { iso2: detected.iso2, name: detected.countryName, flagUrl: detected.flagUrl }
      : null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      setError('Please enter a name (at least 2 characters)');
      return;
    }
    setError(null);
    setSubmitting(true);
    const res = await playAsGuest({
      displayName: displayName.trim(),
      countryIso2: selectedIso2 || detected?.iso2,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Unable to enter arena');
      return;
    }
    onSuccess?.();
  };

  return (
    <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
        </div>
        {activeCountry && (
          <button
            type="button"
            onClick={() => setChangingCountry((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#0B111E] px-2.5 py-1.5 text-xs text-slate-200 hover:border-blue-500 shrink-0"
            title="Detected country flag (click to change)"
          >
            <img
              src={activeCountry.flagUrl}
              alt={activeCountry.name}
              className="h-4 w-6 rounded-sm object-cover"
            />
            <span className="hidden sm:inline">{activeCountry.name}</span>
          </button>
        )}
      </div>

      {changingCountry && countries.length > 0 && (
        <div>
          <select
            value={selectedIso2}
            onChange={(e) => {
              setSelectedIso2(e.target.value);
              setChangingCountry(false);
            }}
            className="w-full rounded-lg border border-[#25334F] bg-[#0B111E] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
          >
            {countries.map((c) => (
              <option key={c.iso2} value={c.iso2}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <div className="pointer-events-none absolute left-3 top-2.5 flex items-center">
            {activeCountry ? (
              <img
                src={activeCountry.flagUrl}
                alt={activeCountry.name}
                className="h-4 w-6 rounded-sm border border-[#25334F] object-cover"
              />
            ) : (
              <Globe2 className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <input
            type="text"
            required
            minLength={2}
            maxLength={20}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Enter your name..."
            className="w-full rounded-lg border border-[#25334F] bg-[#0B111E] pl-11 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 shrink-0"
        >
          {submitting ? 'Entering...' : ctaLabel}
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      {error && <p className="text-xs text-rose-300">{error}</p>}

      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
        <span>
          {activeCountry
            ? `Flag: ${activeCountry.name} (${detected?.source === 'ip_lookup' || detected?.source === 'cdn_header' ? 'IP detected' : 'auto-detected'})`
            : 'Detecting country...'}
        </span>
        <span>
          Optional:{' '}
          <Link href="/auth/login" className="text-blue-400 hover:text-blue-300">
            Sign in
          </Link>
        </span>
      </div>
    </div>
  );
}
