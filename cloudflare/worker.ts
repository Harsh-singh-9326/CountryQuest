interface KvNamespace {
  get(key: string): Promise<string | null>;
}

interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface EdgeEnv {
  COUNTRY_QUEST_KV: KvNamespace;
  ASSETS?: AssetsFetcher;
  ORIGIN_SECRET: string;
  ORIGIN_URL?: string;
  REDIRECT_TARGET_URL?: string;
}

const STATIC_ASSET_PREFIXES = ['/flags/', '/art/', '/avatars/', '/emotes/', '/geo/'];
const STATIC_ASSET_EXACT = new Set(['/title.svg', '/world.webp', '/og-card.png', '/favicon.ico']);

function isStaticPublicAsset(pathname: string): boolean {
  if (STATIC_ASSET_EXACT.has(pathname)) return true;
  return STATIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function handleEdgeRequest(request: Request, env: EdgeEnv): Promise<Response> {
  const incomingUrl = new URL(request.url);

  // Optional 301 redirect from legacy workers.dev host to canonical Pages domain
  const redirectTarget = env.REDIRECT_TARGET_URL?.trim().replace(/\/+$/, '');
  if (
    redirectTarget &&
    (request.method === 'GET' || request.method === 'HEAD') &&
    !incomingUrl.pathname.startsWith('/socket.io/')
  ) {
    const targetHost = new URL(redirectTarget).host;
    if (incomingUrl.host !== targetHost) {
      return Response.redirect(
        `${redirectTarget}${incomingUrl.pathname}${incomingUrl.search}`,
        301,
      );
    }
  }

  // 1. Serve immutable public SVG/image/map assets directly from Cloudflare edge assets
  if (
    env.ASSETS &&
    (request.method === 'GET' || request.method === 'HEAD') &&
    isStaticPublicAsset(incomingUrl.pathname)
  ) {
    const assetRes = await env.ASSETS.fetch(request);
    if (assetRes.status === 200) {
      const cachedHeaders = new Headers(assetRes.headers);
      cachedHeaders.set('X-Content-Type-Options', 'nosniff');
      cachedHeaders.delete('Vary');
      if (incomingUrl.pathname.startsWith('/geo/') || incomingUrl.pathname === '/og-card.png') {
        cachedHeaders.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      } else {
        cachedHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
      }
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers: cachedHeaders,
      });
    }
  }

  // 2. Resolve origin URL cleanly (env var priority avoids stale KV edge cache)
  const rawOrigin = env.ORIGIN_URL?.trim() || (await env.COUNTRY_QUEST_KV.get('origin_url'))?.trim();
  const originBase = rawOrigin?.replace(/\/+$/, '');
  if (!originBase) {
    return new Response('Country Quest origin is starting up. Please retry shortly.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '5' },
    });
  }

  const targetUrl = `${originBase}${incomingUrl.pathname}${incomingUrl.search}`;
  const headers = new Headers(request.headers);
  headers.set('X-Origin-Secret', env.ORIGIN_SECRET);
  headers.set('X-Forwarded-Host', incomingUrl.host);
  headers.set('X-Forwarded-Proto', 'https');
  if (request.headers.get('cf-ipcountry')) {
    headers.set('cf-ipcountry', request.headers.get('cf-ipcountry')!);
  }

  // 3. WebSocket upgrade pass-through for Socket.IO (/socket.io/*)
  const upgradeHeader = request.headers.get('Upgrade');
  if (upgradeHeader && upgradeHeader.toLowerCase() === 'websocket') {
    const wsReq = new Request(targetUrl, {
      method: request.method,
      headers,
    });
    const wsRes = (await fetch(wsReq)) as Response & { webSocket?: WebSocket };
    if (wsRes.webSocket) {
      return new Response(null, {
        status: 101,
        webSocket: wsRes.webSocket,
      } as ResponseInit & { webSocket?: WebSocket });
    }
    return new Response('WebSocket origin did not accept upgrade', {
      status: wsRes.status || 502,
    });
  }

  // 4. Forward SSR / REST API / Socket.IO polling requests cleanly
  const originReq = new Request(targetUrl, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    redirect: 'manual',
  });

  const originRes = await fetch(originReq);
  const respHeaders = new Headers(originRes.headers);
  respHeaders.set('X-Content-Type-Options', 'nosniff');
  respHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  respHeaders.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (incomingUrl.pathname === '/api/og') {
    respHeaders.set('Cache-Control', 'public, max-age=86400');
    respHeaders.delete('Vary');
    respHeaders.delete('Content-Security-Policy');
    respHeaders.delete('X-Frame-Options');
  } else if (incomingUrl.pathname === '/share') {
    respHeaders.set('Cache-Control', 'public, max-age=300');
  } else if (incomingUrl.pathname.startsWith('/api/')) {
    respHeaders.set('Cache-Control', 'no-store, private');
  }

  return new Response(originRes.body, {
    status: originRes.status,
    statusText: originRes.statusText,
    headers: respHeaders,
  });
}

const worker = {
  async fetch(request: Request, env: EdgeEnv): Promise<Response> {
    return handleEdgeRequest(request, env);
  },
};

export default worker;
