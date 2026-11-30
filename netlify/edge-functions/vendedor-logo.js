// Logo de cada vendedor: /menudeo/logo/<usuario>?v=<versión>  (con &og=1: JPG cuadrado para la vista previa de WhatsApp)
// Se guarda en la base de Menudeo (sólo PNG/JPG/WebP, verificado por contenido) y se sirve aquí con caché.
const RETAIL = 'https://hnivrzcjxjofgzgopmbv.supabase.co/rest/v1/';
const RETAIL_KEY = 'sb_publishable_5_IdToHZp3qyPv4aJehepA_VsDI6Vgl';
const TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export default async (request) => {
  const url = new URL(request.url);
  const slug = (url.pathname.match(/^\/menudeo\/logo\/([a-z0-9-]+)\/?$/) || [])[1];
  if (!slug) return new Response('No encontrado', { status: 404 });
  try {
    const r = await fetch(RETAIL + 'rpc/menudeo_vendedor_logo', {
      method: 'POST',
      headers: { apikey: RETAIL_KEY, Authorization: 'Bearer ' + RETAIL_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: slug, p_og: url.searchParams.get('og') === '1' }),
      signal: AbortSignal.timeout(3000),
    });
    const data = r.ok ? await r.json() : null;
    if (!data || !TYPES.has(data.mime) || !data.data) return new Response('Sin logo', { status: 404, headers: { 'cache-control': 'public, max-age=60' } });
    const bin = atob(String(data.data).replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, {
      headers: {
        'content-type': data.mime,
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'",
        // Con ?v= (versión) la URL cambia cada vez que el vendedor sube otro logo
        'cache-control': url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
      },
    });
  } catch (_) {
    return new Response('No disponible', { status: 503 });
  }
};

export const config = { path: '/menudeo/logo/*' };
