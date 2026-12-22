import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as topojson from 'topojson-client';

const require = createRequire(import.meta.url);
const atlas = require('world-atlas/countries-50m.json');
const worldCountries: WorldCountryRaw[] = require('world-countries');

interface WorldCountryRaw {
  name: { common: string; official: string };
  cca2: string;
  ccn3: string;
  cca3: string;
  independent?: boolean;
  unMember?: boolean;
  altSpellings?: string[];
  region: string;
  subregion: string;
  latlng: [number, number];
  area: number;
}

interface GeoFeature {
  type: 'Feature';
  id?: string | number;
  properties: Record<string, unknown>;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

const EXTRA_ALIASES: Record<string, string[]> = {
  USA: ['united states', 'united states of america', 'usa', 'us', 'america'],
  GBR: ['united kingdom', 'uk', 'great britain', 'britain'],
  ARE: ['united arab emirates', 'uae', 'emirates'],
  RUS: ['russia', 'russian federation'],
  KOR: ['south korea', 'republic of korea'],
  PRK: ['north korea', 'democratic peoples republic of korea'],
  COD: ['dr congo', 'democratic republic of the congo', 'congo kinshasa', 'drc'],
  COG: ['republic of the congo', 'congo', 'congo brazzaville'],
  CIV: ['ivory coast', 'cote divoire'],
  CZE: ['czechia', 'czech republic'],
  MKD: ['north macedonia', 'macedonia'],
  SWZ: ['eswatini', 'swaziland'],
  CPV: ['cape verde', 'cabo verde'],
  TLS: ['timor leste', 'east timor'],
  TUR: ['turkey', 'turkiye'],
  MMR: ['myanmar', 'burma'],
  VAT: ['vatican city', 'vatican', 'holy see'],
  FSM: ['micronesia', 'federated states of micronesia'],
  STP: ['sao tome and principe'],
  BIH: ['bosnia and herzegovina', 'bosnia'],
  TTO: ['trinidad and tobago'],
  ATG: ['antigua and barbuda'],
  KNA: ['saint kitts and nevis', 'st kitts and nevis'],
  LCA: ['saint lucia', 'st lucia'],
  VCT: ['saint vincent and the grenadines', 'st vincent and the grenadines'],
  PNG: ['papua new guinea'],
  NLD: ['netherlands', 'holland'],
};

function normalizeName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function roundCoords(coords: number[], precision = 4): number[] {
  return coords.map((n) => Number(n.toFixed(precision)));
}

function ringAreaApprox(ring: number[][]): number {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return (maxX - minX) * (maxY - minY);
}

function ringCentroid(ring: number[][]): [number, number] {
  let sx = 0;
  let sy = 0;
  for (const [x, y] of ring) {
    sx += x;
    sy += y;
  }
  return [sx / ring.length, sy / ring.length];
}

function unwrapRingAntimeridian(ring: number[][]): number[][] {
  if (ring.length === 0) return ring;
  const out: number[][] = [roundCoords(ring[0])];
  let prevX = ring[0][0];
  for (let i = 1; i < ring.length; i++) {
    let [x, y] = ring[i];
    while (x - prevX > 180) x -= 360;
    while (x - prevX < -180) x += 360;
    prevX = x;
    out.push(roundCoords([x, y]));
  }
  return out;
}

function computeBBox(polygons: number[][][][]): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const poly of polygons) {
    for (const ring of poly) {
      for (const [lng, lat] of ring) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }
  return [
    Number(minLng.toFixed(4)),
    Number(minLat.toFixed(4)),
    Number(maxLng.toFixed(4)),
    Number(maxLat.toFixed(4)),
  ];
}

/**
 * Extracts a clean silhouette geometry for Border Battle:
 * - Unwraps antimeridian-crossing rings (e.g., Fiji, Russia).
 * - Filters out distant overseas territories (> 25 deg away from main landmass)
 *   so countries like France or Netherlands display their recognizable homeland silhouette.
 */
function buildSilhouetteGeometry(geometry: GeoFeature['geometry']): {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
  bbox: [number, number, number, number];
  pointCount: number;
} {
  const rawPolygons: number[][][][] =
    geometry.type === 'Polygon'
      ? [geometry.coordinates as number[][][]]
      : (geometry.coordinates as number[][][][]);

  // Compute approximate bounding area & centroid for each polygon outer ring
  const meta = rawPolygons.map((poly) => {
    const outer = poly[0] ?? [];
    return {
      poly,
      area: ringAreaApprox(outer),
      centroid: ringCentroid(outer),
    };
  });

  meta.sort((a, b) => b.area - a.area);
  const primary = meta[0];

  // Keep polygons belonging to the primary homeland cluster (within 25 deg or >= 15% of primary area, unless Russia/USA/Indonesia/etc. where contiguous span is wider)
  const kept = meta
    .filter((m, idx) => {
      if (idx === 0) return true;
      const dx = Math.abs(m.centroid[0] - primary.centroid[0]);
      const wrappedDx = Math.min(dx, 360 - dx);
      const dy = Math.abs(m.centroid[1] - primary.centroid[1]);
      // Keep nearby islands/exclaves within 22 degrees lat and 35 degrees lng
      return dy <= 22 && wrappedDx <= 35 && m.area >= primary.area * 0.002;
    })
    .map((m) => m.poly);

  // Align polygon centroids relative to primary centroid to handle antimeridian cleanly
  const alignedPolys = kept.map((poly) =>
    poly.map((ring) => {
      const unwrapped = unwrapRingAntimeridian(ring);
      const c = ringCentroid(unwrapped);
      let shift = 0;
      if (c[0] - primary.centroid[0] > 180) shift = -360;
      if (c[0] - primary.centroid[0] < -180) shift = 360;
      if (shift === 0) return unwrapped;
      return unwrapped.map(([x, y]) => roundCoords([x + shift, y]));
    }),
  );

  let pointCount = 0;
  for (const poly of alignedPolys) {
    for (const ring of poly) {
      pointCount += ring.length;
    }
  }

  const bbox = computeBBox(alignedPolys);
  if (alignedPolys.length === 1) {
    return {
      type: 'Polygon',
      coordinates: alignedPolys[0],
      bbox,
      pointCount,
    };
  }
  return {
    type: 'MultiPolygon',
    coordinates: alignedPolys,
    bbox,
    pointCount,
  };
}

function main() {
  const rootDir = process.cwd();
  const dataDir = path.join(rootDir, 'data');
  const flagsOutDir = path.join(rootDir, 'public', 'flags');
  const geoOutDir = path.join(rootDir, 'public', 'geo');

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(flagsOutDir, { recursive: true });
  fs.mkdirSync(geoOutDir, { recursive: true });

  const geoCollection = topojson.feature(atlas, atlas.objects.countries) as unknown as {
    type: 'FeatureCollection';
    features: GeoFeature[];
  };

  const sovereignRaw = worldCountries.filter(
    (c) => c.independent === true && c.ccn3 && c.cca2 && c.cca3,
  );

  const byNumeric = new Map<string, WorldCountryRaw>();
  for (const c of sovereignRaw) {
    const padded = c.ccn3.padStart(3, '0');
    if (byNumeric.has(padded)) {
      throw new Error(`Duplicate ccn3 detected: ${padded}`);
    }
    byNumeric.set(padded, c);
  }

  const featureByNumeric = new Map<string, GeoFeature>();
  const mapFeatures: GeoFeature[] = [];

  for (const feat of geoCollection.features) {
    const numId = feat.id != null ? String(feat.id).padStart(3, '0') : '';
    const sovereign = byNumeric.get(numId);

    // MapLibre wraps tiles at the dateline. A ring crossing from 180 to -180
    // would otherwise draw a spurious edge across the entire map.
    if (sovereign) {
      const fix = (ring: number[][]) =>
        ring.some(([x], i) => i > 0 && Math.abs(x - ring[i - 1][0]) > 180)
          ? unwrapRingAntimeridian(ring)
          : ring;
      feat.geometry.coordinates =
        feat.geometry.type === 'Polygon'
          ? (feat.geometry.coordinates as number[][][]).map(fix)
          : (feat.geometry.coordinates as number[][][][]).map((poly) => poly.map(fix));
    }
    if (sovereign) {
      featureByNumeric.set(numId, feat);
      mapFeatures.push({
        type: 'Feature',
        id: sovereign.cca3,
        properties: {
          iso3: sovereign.cca3,
          iso2: sovereign.cca2.toLowerCase(),
          name: sovereign.name.common,
          sovereign: true,
        },
        geometry: feat.geometry,
      });
    } else {
      // Non-sovereign territory or special region: rendered on map for geographic completeness,
      // explicitly marked sovereign: false per geography content policy.
      mapFeatures.push({
        type: 'Feature',
        properties: {
          iso3: numId || 'TERRITORY',
          iso2: '',
          name: String(feat.properties?.name ?? 'Territory'),
          sovereign: false,
        },
        geometry: feat.geometry,
      });
    }
  }

  const flagIconsDir = path.join(rootDir, 'node_modules', 'flag-icons', 'flags', '4x3');
  const countriesOut: Array<Record<string, unknown>> = [];
  const silhouettesOut: Record<string, unknown> = {};
  const seenIso3 = new Set<string>();

  for (const c of sovereignRaw) {
    const numericCode = c.ccn3.padStart(3, '0');
    const iso2 = c.cca2.toLowerCase();
    const iso3 = c.cca3.toUpperCase();

    if (seenIso3.has(iso3)) {
      throw new Error(`Duplicate ISO3: ${iso3}`);
    }
    seenIso3.add(iso3);

    const srcFlag = path.join(flagIconsDir, `${iso2}.svg`);
    if (!fs.existsSync(srcFlag)) {
      throw new Error(`Missing flag SVG for ${iso3} (${iso2})`);
    }
    fs.copyFileSync(srcFlag, path.join(flagsOutDir, `${iso2}.svg`));

    const feat = featureByNumeric.get(numericCode);
    const hasGeometry = Boolean(feat);

    const acceptedSet = new Set<string>();
    acceptedSet.add(normalizeName(c.name.common));
    acceptedSet.add(normalizeName(c.name.official));
    for (const alt of c.altSpellings ?? []) {
      const norm = normalizeName(alt);
      if (norm.length >= 3) acceptedSet.add(norm);
    }
    for (const extra of EXTRA_ALIASES[iso3] ?? []) {
      acceptedSet.add(normalizeName(extra));
    }

    let bbox: [number, number, number, number] = [0, 0, 0, 0];
    let silhouetteEligible = false;

    if (feat) {
      const sil = buildSilhouetteGeometry(feat.geometry);
      bbox = sil.bbox;
      // Require sufficient area & polygon detail for unambiguous Border Battle silhouettes
      silhouetteEligible = c.area >= 2000 && sil.pointCount >= 12;
      if (silhouetteEligible) {
        silhouettesOut[iso3] = {
          type: sil.type,
          coordinates: sil.coordinates,
          bbox: sil.bbox,
        };
      }
    }

    // Hangman uses clean ASCII-representable country names (Latin characters)
    const asciiSafeName = c.name.common.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const eligibleHangman = /^[A-Za-z\s\-'.&]+$/.test(asciiSafeName) && asciiSafeName.length >= 3;

    countriesOut.push({
      id: iso3,
      iso2,
      iso3,
      numericCode,
      name: asciiSafeName,
      officialName: c.name.official,
      region: c.region,
      subregion: c.subregion || c.region,
      acceptedNames: Array.from(acceptedSet),
      flagUrl: `/flags/${iso2}.svg`,
      centroid: [Number((c.latlng?.[1] ?? 0).toFixed(4)), Number((c.latlng?.[0] ?? 0).toFixed(4))],
      bbox,
      areaKm2: Math.round(c.area),
      eligibleFlagRoulette: hasGeometry && c.area >= 400,
      eligibleCountryHangman: eligibleHangman,
      eligibleBorderBattle: hasGeometry && silhouetteEligible,
      sovereigntyStatus: 'sovereign',
    });
  }

  countriesOut.sort((a, b) => String(a.name).localeCompare(String(b.name)));

  fs.writeFileSync(path.join(dataDir, 'countries.json'), JSON.stringify(countriesOut, null, 2));
  fs.writeFileSync(path.join(dataDir, 'silhouettes.json'), JSON.stringify(silhouettesOut));
  fs.writeFileSync(
    path.join(geoOutDir, 'countries.geojson'),
    JSON.stringify({
      type: 'FeatureCollection',
      features: mapFeatures,
    }),
  );

  const flagCount = countriesOut.filter((c) => c.eligibleFlagRoulette).length;
  const hangmanCount = countriesOut.filter((c) => c.eligibleCountryHangman).length;
  const borderCount = countriesOut.filter((c) => c.eligibleBorderBattle).length;

  console.log(
    `Generated geographic dataset: ${countriesOut.length} sovereign countries ` +
      `(FlagRoulette=${flagCount}, Hangman=${hangmanCount}, BorderBattle=${borderCount}), ` +
      `${mapFeatures.length} total map features.`,
  );
}

main();
