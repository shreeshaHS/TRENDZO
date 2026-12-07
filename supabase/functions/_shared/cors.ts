const DEFAULT_PRODUCTION_ORIGIN = 'https://trendzo-brown.vercel.app';

export function normalizeOrigin(url?: string | null): string {
  if (!url) return '';
  return url.trim().replace(/\/+$/, '');
}

export function getAllowedOrigins(): string[] {
  const configured = normalizeOrigin(
    Deno.env.get('ALLOWED_ORIGIN') || Deno.env.get('VITE_APP_URL') || DEFAULT_PRODUCTION_ORIGIN
  );
  const extra = (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map((s) => normalizeOrigin(s))
    .filter(Boolean);

  return Array.from(
    new Set([
      configured,
      ...extra,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:4173',
    ].filter(Boolean))
  );
}

export function buildCorsHeaders(req: Request): Record<string, string> {
  const requestOrigin = normalizeOrigin(req.headers.get('origin'));
  const allowed = getAllowedOrigins();
  const allowOrigin = requestOrigin && allowed.includes(requestOrigin) ? requestOrigin : allowed[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}
