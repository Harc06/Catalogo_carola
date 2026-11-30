// Vista previa (WhatsApp, Facebook, etc.) del catálogo de cada vendedor: /menudeo/v/<usuario>
// Cambia título, descripción e imagen de la tarjeta por la empresa del vendedor y una foto de sus modelos.
// Si algo falla, entrega la página sin cambios.
const RETAIL = 'https://hnivrzcjxjofgzgopmbv.supabase.co/rest/v1/';
const RETAIL_KEY = 'sb_publishable_5_IdToHZp3qyPv4aJehepA_VsDI6Vgl';
const WHOLE = 'https://gfkjdpuhbxfwajbkzfap.supabase.co/rest/v1/';
const WHOLE_KEY = 'sb_publishable_Dbg1YhOyxOxgxcvwr9fWtg_mI4iwUw7';
const PHOTO = /^https:\/\/gfkjdpuhbxfwajbkzfap\.supabase\.co\/storage\/v1\/object\/public\/Productos\//;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const headers = (k) => ({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' });

async function vendorData(slug) {
  const r = await fetch(RETAIL + 'rpc/menudeo_catalogo_vendedor', { method: 'POST', headers: headers(RETAIL_KEY), body: JSON.stringify({ p_slug: slug }), signal: AbortSignal.timeout(2500) });
  return r.ok ? r.json() : null;
}

async function coverPhoto(items) {
  // Modelo con más pares primero, para que la tarjeta muestre algo que sí está disponible
  const totals = new Map();
  for (const i of items) totals.set(i.modelo, (totals.get(i.modelo) || 0) + Number(i.talla_3) + Number(i.talla_4) + Number(i.talla_5) + Number(i.talla_6));
  const models = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m).slice(0, 15);
  if (!models.length) return '';
  const list = models.map((m) => '"' + String(m).replace(/["\\]/g, '') + '"').join(',');
  const r = await fetch(WHOLE + 'modelos?select=modelo,variantes(imagenes(url,orden))&modelo=in.(' + encodeURIComponent(list) + ')', { headers: headers(WHOLE_KEY), signal: AbortSignal.timeout(2500) });
  if (!r.ok) return '';
  const rows = await r.json();
  for (const m of models) {
    const row = rows.find((x) => String(x.modelo).trim().toLowerCase() === String(m).trim().toLowerCase());
    const imgs = (row?.variantes || []).flatMap((v) => v.imagenes || []).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
    const url = imgs.find((i) => PHOTO.test(i.url))?.url;
    if (url) return url;
  }
  return '';
}

const setMeta = (html, attr, key, value) => {
  const re = new RegExp('<meta ' + attr + '="' + key + '" content="[^"]*">');
  const tag = '<meta ' + attr + '="' + key + '" content="' + esc(value) + '">';
  return re.test(html) ? html.replace(re, tag) : html.replace('</head>', tag + '</head>');
};
const removeMeta = (html, attr, key) => html.replace(new RegExp('<meta ' + attr + '="' + key + '" content="[^"]*">'), '');

export default async (request, context) => {
  const response = await context.next();
  try {
    const url = new URL(request.url);
    const slug = (url.pathname.match(/^\/menudeo\/v\/([a-z0-9-]+)\/?$/) || [])[1];
    if (!slug || !(response.headers.get('content-type') || '').includes('text/html')) return response;
    const data = await vendorData(slug);
    if (!data || !data.vendedor) return response;
    // Enlace anterior (el vendedor cambió el nombre de su empresa): lleva al enlace actual
    if (data.enlace && data.enlace !== slug) return Response.redirect(url.origin + '/menudeo/v/' + data.enlace + url.search, 302);
    const v = data.vendedor;
    const items = Array.isArray(data.items) ? data.items : [];
    const marca = v.empresa || 'Catálogo de ' + v.nombre;
    const modelos = new Set(items.map((i) => String(i.modelo).trim().toLowerCase())).size;
    const desc = 'Calzado por par' + (modelos ? ' · ' + modelos + (modelos === 1 ? ' modelo disponible' : ' modelos disponibles') : '') + '. Elige modelo, color y talla y haz tu pedido por WhatsApp.';
    const pageUrl = url.origin + '/menudeo/v/' + slug;
    // Con logo: la tarjeta muestra el logo del vendedor; si no, una foto de sus modelos
    const logoImg = v.logo_v && v.logo_og ? url.origin + '/menudeo/logo/' + slug + '?og=1&v=' + v.logo_v : '';
    let photo = '';
    if (!logoImg) { try { photo = await coverPhoto(items); } catch (_) { /* sin foto: se quita la imagen de CAROLA */ } }

    let html = await response.clone().text();
    html = html.replace(/<title>[^<]*<\/title>/, '<title>' + esc(marca) + '</title>');
    html = html.replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + esc(pageUrl) + '">');
    html = html.replace(/<script type="application\/ld\+json">[^<]*<\/script>/, '');
    html = setMeta(html, 'name', 'description', desc);
    html = setMeta(html, 'property', 'og:site_name', marca);
    html = setMeta(html, 'property', 'og:title', marca);
    html = setMeta(html, 'property', 'og:description', desc);
    html = setMeta(html, 'property', 'og:url', pageUrl);
    html = setMeta(html, 'name', 'twitter:title', marca);
    html = setMeta(html, 'name', 'robots', 'noindex');
    if (logoImg) {
      html = setMeta(html, 'property', 'og:image', logoImg);
      html = setMeta(html, 'name', 'twitter:image', logoImg);
      html = setMeta(html, 'property', 'og:image:width', '600');
      html = setMeta(html, 'property', 'og:image:height', '600');
      html = setMeta(html, 'property', 'og:image:type', 'image/jpeg');
      html = setMeta(html, 'name', 'twitter:card', 'summary');
    } else if (photo) {
      const img = url.origin + '/.netlify/images?url=' + encodeURIComponent(photo) + '&w=1200&q=80&fm=jpg';
      html = setMeta(html, 'property', 'og:image', img);
      html = setMeta(html, 'name', 'twitter:image', img);
      html = removeMeta(removeMeta(html, 'property', 'og:image:width'), 'property', 'og:image:height');
      html = setMeta(html, 'name', 'twitter:card', 'summary');
    } else {
      for (const [a, k] of [['property', 'og:image'], ['property', 'og:image:width'], ['property', 'og:image:height'], ['name', 'twitter:image']]) html = removeMeta(html, a, k);
      html = setMeta(html, 'name', 'twitter:card', 'summary');
    }
    const out = new Headers(response.headers);
    out.delete('content-length');
    out.set('cache-control', 'public, max-age=0, must-revalidate');
    return new Response(html, { status: response.status, headers: out });
  } catch (_) {
    return response;
  }
};

export const config = { path: '/menudeo/v/*' };
