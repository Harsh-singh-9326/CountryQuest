import { getAllCountries } from './country-store.js';

export interface DetectedCountryResult {
  iso2: string;
  iso3: string;
  countryName: string;
  flagUrl: string;
  source: 'cdn_header' | 'ip_lookup' | 'accept_language' | 'timezone' | 'default';
}

const TIMEZONE_TO_ISO2: Record<string, string> = {
  'Asia/Kolkata': 'in',
  'Asia/Calcutta': 'in',
  'Asia/Karachi': 'pk',
  'Asia/Shanghai': 'cn',
  'Asia/Tokyo': 'jp',
  'Asia/Seoul': 'kr',
  'Asia/Dubai': 'ae',
  'Asia/Riyadh': 'sa',
  'Asia/Bangkok': 'th',
  'Asia/Jakarta': 'id',
  'Asia/Ho_Chi_Minh': 'vn',
  'Asia/Kuala_Lumpur': 'my',
  'Asia/Tehran': 'ir',
  'Asia/Baghdad': 'iq',
  'Asia/Jerusalem': 'il',
  'Asia/Yerevan': 'am',
  'Asia/Baku': 'az',
  'Europe/London': 'gb',
  'Europe/Paris': 'fr',
  'Europe/Berlin': 'de',
  'Europe/Rome': 'it',
  'Europe/Madrid': 'es',
  'Europe/Lisbon': 'pt',
  'Europe/Amsterdam': 'nl',
  'Europe/Zurich': 'ch',
  'Europe/Stockholm': 'se',
  'Europe/Oslo': 'no',
  'Europe/Helsinki': 'fi',
  'Europe/Moscow': 'ru',
  'Europe/Kyiv': 'ua',
  'Europe/Istanbul': 'tr',
  'America/New_York': 'us',
  'America/Chicago': 'us',
  'America/Denver': 'us',
  'America/Los_Angeles': 'us',
  'America/Toronto': 'ca',
  'America/Vancouver': 'ca',
  'America/Sao_Paulo': 'br',
  'America/Argentina/Buenos_Aires': 'ar',
  'America/Mexico_City': 'mx',
  'Australia/Sydney': 'au',
  'Australia/Melbourne': 'au',
  'Africa/Cairo': 'eg',
  'Africa/Johannesburg': 'za',
  'Africa/Lagos': 'ng',
};

export function findCountryByIso2(iso2: string | null | undefined) {
  if (!iso2) return undefined;
  const lower = iso2.trim().toLowerCase();
  return getAllCountries().find((c) => c.iso2 === lower);
}

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, '').trim();
  if (!clean) return true;
  if (clean === '127.0.0.1' || clean === '::1' || clean === 'localhost') return true;
  if (
    clean.startsWith('10.') ||
    clean.startsWith('192.168.') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd')
  ) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(clean);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function extractIso2FromAcceptLanguage(header: string | null): string | null {
  if (!header) return null;
  const parts = header.split(',');
  for (const part of parts) {
    const tag = part.split(';')[0].trim();
    const regionMatch = /^[a-z]{2,3}[-_]([A-Za-z]{2})$/.exec(tag);
    if (regionMatch) {
      return regionMatch[1].toLowerCase();
    }
  }
  return null;
}

export async function detectCountryFromRequest(params: {
  headers: Headers;
  clientIp?: string;
  timezoneHint?: string | null;
}): Promise<DetectedCountryResult> {
  const { headers, timezoneHint } = params;

  // 1. Standard CDN / Reverse-Proxy Geo Headers (Cloudflare, Vercel, Nginx GeoIP)
  const cdnHeader =
    headers.get('cf-ipcountry') ||
    headers.get('x-vercel-ip-country') ||
    headers.get('x-country-code');

  if (cdnHeader && cdnHeader !== 'XX' && cdnHeader !== 'T1') {
    const match = findCountryByIso2(cdnHeader);
    if (match) {
      return {
        iso2: match.iso2,
        iso3: match.iso3,
        countryName: match.name,
        flagUrl: match.flagUrl,
        source: 'cdn_header',
      };
    }
  }

  // 2. Public IP Geolocation Lookup (fast 1.5s timeout, non-blocking fallback)
  const forwardedFor = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = headers.get('x-real-ip')?.trim();
  const ip = params.clientIp || forwardedFor || realIp || '';

  if (process.env.ENABLE_IP_LOOKUP === 'true' && ip && !isPrivateOrLoopbackIp(ip)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(
        `https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`,
        {
          signal: controller.signal,
        },
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as { success?: boolean; country_code?: string };
        if (data.success && data.country_code) {
          const match = findCountryByIso2(data.country_code);
          if (match) {
            return {
              iso2: match.iso2,
              iso3: match.iso3,
              countryName: match.name,
              flagUrl: match.flagUrl,
              source: 'ip_lookup',
            };
          }
        }
      }
    } catch {
      // Offline or rate-limited IP lookup falls through cleanly to timezone/language
    }
  }

  // 3. Timezone hint from browser (accurate even behind localhost/NAT)
  if (timezoneHint && TIMEZONE_TO_ISO2[timezoneHint]) {
    const match = findCountryByIso2(TIMEZONE_TO_ISO2[timezoneHint]);
    if (match) {
      return {
        iso2: match.iso2,
        iso3: match.iso3,
        countryName: match.name,
        flagUrl: match.flagUrl,
        source: 'timezone',
      };
    }
  }

  // 4. Accept-Language region tag (e.g. en-IN, en-GB, fr-FR)
  const langIso2 = extractIso2FromAcceptLanguage(headers.get('accept-language'));
  if (langIso2) {
    const match = findCountryByIso2(langIso2);
    if (match) {
      return {
        iso2: match.iso2,
        iso3: match.iso3,
        countryName: match.name,
        flagUrl: match.flagUrl,
        source: 'accept_language',
      };
    }
  }

  // 5. Safe default
  const fallback = findCountryByIso2('us') ?? getAllCountries()[0];
  return {
    iso2: fallback.iso2,
    iso3: fallback.iso3,
    countryName: fallback.name,
    flagUrl: fallback.flagUrl,
    source: 'default',
  };
}
