import { NextResponse } from 'next/server';
import { getAllCountries } from '../../../../server/geo/country-store.js';

export async function GET() {
  const countries = getAllCountries().map((c) => ({
    iso2: c.iso2,
    iso3: c.iso3,
    name: c.name,
    region: c.region,
    subregion: c.subregion,
    flagUrl: c.flagUrl,
    eligibleFlagRoulette: c.eligibleFlagRoulette,
    eligibleCountryHangman: c.eligibleCountryHangman,
    eligibleBorderBattle: c.eligibleBorderBattle,
  }));
  return NextResponse.json({ count: countries.length, countries });
}
