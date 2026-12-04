const UPSTREAM_ORIGIN = 'https://preexam-api.jimwar02.workers.dev';

/**
 * Transparently proxy /api/* requests on *.pages.dev to the preexam-api Worker.
 * On preexam.online, the Cloudflare Worker route (preexam.online/api/*) takes
 * precedence directly, so preexam.online is completely unaffected.
 */
export async function onRequest(context) {
  const { request } = context;
  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(incomingUrl.pathname + incomingUrl.search, UPSTREAM_ORIGIN);

  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.set('x-forwarded-host', incomingUrl.host);
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));

  const isBodyAllowed = request.method !== 'GET' && request.method !== 'HEAD';
  const proxyRequest = new Request(targetUrl.toString(), {
    method: request.method,
    headers,
    body: isBodyAllowed ? request.body : undefined,
    redirect: 'manual',
  });

  return fetch(proxyRequest);
}
