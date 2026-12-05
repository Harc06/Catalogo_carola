// SEO de la página de producto: /producto.html?modelo=<modelo>
// Antes de enviar la página, escribe el título, la descripción, la imagen para compartir,
// la dirección canónica y los datos estructurados (Product y BreadcrumbList) del modelo.
// Así los buscadores y WhatsApp ven el modelo real sin esperar al JavaScript.
// Si algo falla o el modelo no existe, entrega la página sin cambios.
const WHOLE = 'https://gfkjdpuhbxfwajbkzfap.supabase.co/rest/v1/';
const WHOLE_KEY = 'sb_publishable_Dbg1YhOyxOxgxcvwr9fWtg_mI4iwUw7';
const SITE = 'https://calzadocarola.com';
const PHOTO = /^https:\/\/gfkjdpuhbxfwajbkzfap\.supabase\.co\/storage\/v1\/object\/public\/Productos\//;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const headers = { apikey: WHOLE_KEY, Authorization: 'Bearer ' + WHOLE_KEY };
const titleCase = (s) => String(s || '').toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

export async function productData(modelo) {
  const select = 'select=modelo,categoria,activo,mostrar_catalogo,variantes(color,activo,inventario_mayoreo(existencia),imagenes(url,orden))';
  const q = (op) => fetch(WHOLE + 'modelos?' + select + '&activo=eq.true&modelo=' + op + '.' + encodeURIComponent(modelo) + '&limit=1', { headers, signal: AbortSignal.timeout(2500) });
  let r = await q('eq');
  let rows = r.ok ? await r.json() : [];
  if (!rows.length) { r = await q('ilike'); rows = r.ok ? await r.json() : []; }
  const m = rows[0];
  if (!m || m.mostrar_catalogo === false) return null;
  const stockOf = (v) => [].concat(v.inventario_mayoreo || []).reduce((s, i) => s + Number(i?.existencia || 0), 0);
  const variants = (m.variantes || []).filter((v) => v.activo !== false);
  const inStock = variants.filter((v) => stockOf(v) > 0);
  const images = [];
  for (const v of (inStock.length ? inStock : variants)) {
    const imgs = (v.imagenes || []).filter((i) => PHOTO.test(i.url)).sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999));
    if (imgs[0]) images.push(imgs[0].url);
  }
  return { modelo: m.modelo, categoria: m.categoria || '', colores: [...new Set(inStock.map((v) => titleCase(v.color)))], disponible: inStock.length > 0, images };
}

const setMeta = (html, attr, key, value) => {
  const re = new RegExp('<meta ' + attr + '="' + key + '" content="[^"]*">');
  const tag = '<meta ' + attr + '="' + key + '" content="' + esc(value) + '">';
  return re.test(html) ? html.replace(re, tag) : html.replace('</head>', tag + '\n</head>');
};
const imgUrl = (u, w) => SITE + '/.netlify/images?url=' + encodeURIComponent(u) + '&w=' + w + '&q=80&fm=jpg';

export function applySeo(html, p) {
  const cat = p.categoria ? titleCase(p.categoria) : 'Calzado';
  const title = 'Modelo ' + p.modelo + ' · ' + cat + ' de mayoreo | Calzado Carola';
  const colores = p.colores.slice(0, 8).join(', ');
  const desc = 'Modelo ' + p.modelo + ' de ' + cat.toLowerCase() + ' de mayoreo en Calzado Carola, León, Guanajuato.' +
    (p.disponible ? ' Colores disponibles: ' + colores + (p.colores.length > 8 ? ' y más' : '') + '.' : ' Consulta disponibilidad.') +
    ' Pedido desde 6 pares por color, con envíos a todo México.';
  const url = SITE + '/producto.html?modelo=' + encodeURIComponent(p.modelo);
  html = html.replace(/<title>[^<]*<\/title>/, '<title>' + esc(title) + '</title>');
  html = html.replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + esc(url) + '">');
  html = setMeta(html, 'name', 'description', desc);
  html = setMeta(html, 'property', 'og:title', title);
  html = setMeta(html, 'property', 'og:description', desc);
  html = setMeta(html, 'property', 'og:url', url);
  html = setMeta(html, 'name', 'twitter:title', title);
  html = setMeta(html, 'name', 'twitter:description', desc);
  if (p.images[0]) {
    html = setMeta(html, 'property', 'og:image', imgUrl(p.images[0], 1200));
    html = setMeta(html, 'property', 'og:image:alt', 'Modelo ' + p.modelo + ' de Calzado Carola');
    html = setMeta(html, 'name', 'twitter:image', imgUrl(p.images[0], 1200));
  }
  if (!p.disponible) html = setMeta(html, 'name', 'robots', 'noindex,follow');
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'Product',
      name: 'Modelo ' + p.modelo, sku: String(p.modelo), category: cat, description: desc, url,
      brand: { '@type': 'Brand', name: 'Calzado Carola' },
      ...(p.images.length ? { image: p.images.slice(0, 6).map((u) => imgUrl(u, 1200)) } : {}),
      ...(p.colores.length ? { color: p.colores.join(', ') } : {}),
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Catálogo', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Modelo ' + p.modelo, item: url },
      ],
    },
  ];
  const script = '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>';
  return html.replace('</head>', script + '\n</head>');
}

export default async (request, context) => {
  const response = await context.next();
  try {
    const modelo = (new URL(request.url).searchParams.get('modelo') || '').trim();
    if (!modelo || modelo.length > 80 || !(response.headers.get('content-type') || '').includes('text/html')) return response;
    const p = await productData(modelo);
    if (!p) return response;
    const html = applySeo(await response.clone().text(), p);
    const out = new Headers(response.headers);
    out.delete('content-length');
    out.set('cache-control', 'public, max-age=0, must-revalidate');
    return new Response(html, { status: response.status, headers: out });
  } catch (_) {
    return response;
  }
};

export const config = { path: '/producto.html' };
