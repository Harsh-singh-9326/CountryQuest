import fs from 'node:fs';
import path from 'node:path';

interface GeoFeature {
  properties?: {
    iso3?: string;
    name?: string;
    sovereign?: boolean | string;
  };
  geometry?: {
    type?: string;
    coordinates?: unknown;
  };
}

function projectPoint(lng: number, lat: number): [number, number] {
  const x = ((lng + 180) / 360) * 1000;
  // Equirectangular clipped nicely at [-62, 84] so Antarctica doesn't dominate
  const clampedLat = Math.max(-62, Math.min(84, lat));
  const y = ((84 - clampedLat) / 146) * 500;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

function simplifyRing(ring: number[][], maxPts = 42): number[][] {
  if (ring.length <= maxPts) return ring;
  const step = Math.max(1, Math.ceil(ring.length / maxPts));
  const out: number[][] = [];
  for (let i = 0; i < ring.length; i += step) {
    out.push(ring[i]);
  }
  const last = ring[ring.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

function ringToPath(ring: number[][]): string {
  const simplified = simplifyRing(ring);
  if (simplified.length < 3) return '';
  let d = '';
  let prevX = -9999;
  let prevY = -9999;
  for (let i = 0; i < simplified.length; i++) {
    const [x, y] = projectPoint(simplified[i][0], simplified[i][1]);
    if (i > 0 && Math.abs(x - prevX) < 0.3 && Math.abs(y - prevY) < 0.3) continue;
    d += `${d ? 'L' : 'M'}${x},${y}`;
    prevX = x;
    prevY = y;
  }
  return d ? `${d}Z` : '';
}

const raw = fs.readFileSync(path.resolve(process.cwd(), 'public/geo/countries.geojson'), 'utf8');
const geo = JSON.parse(raw) as { features: GeoFeature[] };

const out: Array<{ iso3: string; name: string; sovereign: boolean; d: string }> = [];

for (const feat of geo.features) {
  const iso3 = feat.properties?.iso3 ?? '';
  const name = feat.properties?.name ?? '';
  const sovereign = feat.properties?.sovereign === true || feat.properties?.sovereign === 'true';
  const geom = feat.geometry;
  if (!geom?.coordinates || !iso3 || !name) continue;

  const polygons: number[][][][] =
    geom.type === 'Polygon'
      ? [geom.coordinates as number[][][]]
      : geom.type === 'MultiPolygon'
        ? (geom.coordinates as number[][][][])
        : [];

  const pathParts: string[] = [];
  for (const poly of polygons) {
    for (let rIdx = 0; rIdx < poly.length; rIdx++) {
      // Skip tiny islands after main landmasses if outer ring is minuscule
      const ring = poly[rIdx];
      if (!Array.isArray(ring) || ring.length < 3) continue;
      const d = ringToPath(ring);
      if (d) pathParts.push(d);
    }
  }

  if (pathParts.length > 0) {
    out.push({ iso3, name, sovereign, d: pathParts.join('') });
  }
}

const target = path.resolve(process.cwd(), 'public/geo/countries-lite.json');
fs.writeFileSync(target, JSON.stringify(out));
console.log(`Generated ${target}: ${out.length} countries, ${(fs.statSync(target).size / 1024).toFixed(1)} KB`);
