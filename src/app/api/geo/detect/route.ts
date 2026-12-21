import { NextResponse } from 'next/server';
import { detectCountryFromRequest } from '../../../../../server/geo/ip-country.js';
import { getClientIp } from '../../../../lib/server-auth.js';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tz = url.searchParams.get('tz');
  const ip = getClientIp(request);

  const detected = await detectCountryFromRequest({
    headers: request.headers,
    clientIp: ip,
    timezoneHint: tz,
  });

  return NextResponse.json(detected);
}
