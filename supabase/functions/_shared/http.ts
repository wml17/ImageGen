export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}

export function isAllowedOrigin(origin: string | null, allowedOrigins: string): boolean {
  if (!origin) return false;
  return allowedOrigins
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .includes(origin);
}

export function corsHeaders(request: Request, allowedOrigins: string): Record<string, string> {
  const origin = request.headers.get('Origin');
  if (!isAllowedOrigin(origin, allowedOrigins)) {
    return {};
  }
  return {
    'Access-Control-Allow-Origin': origin as string,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, apikey, Content-Type, x-inkglow-test-failure',
    'Access-Control-Max-Age': '86400',
  };
}

export function optionsResponse(request: Request, allowedOrigins: string): Response {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request, allowedOrigins),
  });
}
