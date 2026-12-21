import { describe, expect, it } from 'vitest';
import {
  detectCountryFromRequest,
  isPrivateOrLoopbackIp,
} from '../../server/geo/ip-country.js';

describe('IP & Locale Country Flag Detection', () => {
  it('identifies private and loopback IPs safely', () => {
    expect(isPrivateOrLoopbackIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrLoopbackIp('::1')).toBe(true);
    expect(isPrivateOrLoopbackIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrLoopbackIp('192.168.1.44')).toBe(true);
    expect(isPrivateOrLoopbackIp('172.16.0.1')).toBe(true);
    expect(isPrivateOrLoopbackIp('8.8.8.8')).toBe(false);
  });

  it('resolves country flag from CDN/proxy IP headers', async () => {
    const res = await detectCountryFromRequest({
      headers: new Headers({ 'cf-ipcountry': 'IN' }),
      clientIp: '127.0.0.1',
    });
    expect(res.iso2).toBe('in');
    expect(res.countryName).toBe('India');
    expect(res.flagUrl).toBe('/flags/in.svg');
    expect(res.source).toBe('cdn_header');
  });

  it('falls back cleanly to timezone and accept-language when behind localhost', async () => {
    const tzRes = await detectCountryFromRequest({
      headers: new Headers(),
      clientIp: '127.0.0.1',
      timezoneHint: 'Asia/Kolkata',
    });
    expect(tzRes.iso2).toBe('in');
    expect(tzRes.flagUrl).toBe('/flags/in.svg');
    expect(tzRes.source).toBe('timezone');

    const langRes = await detectCountryFromRequest({
      headers: new Headers({ 'accept-language': 'fr-FR,fr;q=0.9' }),
      clientIp: '127.0.0.1',
    });
    expect(langRes.iso2).toBe('fr');
    expect(langRes.flagUrl).toBe('/flags/fr.svg');
    expect(langRes.source).toBe('accept_language');
  });
});
