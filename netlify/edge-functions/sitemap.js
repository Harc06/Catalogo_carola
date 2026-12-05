// sitemap.xml dinámico: página principal, menudeo y cada modelo visible con existencia,
// con sus fotos para Google Imágenes. Se actualiza solo cuando cambia el catálogo.
// Si algo falla, entrega el sitemap.xml estático del repositorio.
const WHOLE = 'https://gfkjdpuhbxfwajbkzfap.supabase.co/rest/v1/';
const WHOLE_KEY = 'sb_publishable_Dbg1YhOyxOxgxcvwr9fWtg_mI4iwUw7';
const SITE = 'https://calzadocarola.com';
const PHOTO = /^https:\/\/gfkjdpuhbxfwajbkzfap\.supabase\.co\/storage\/v1\/object\/public\/Productos\//;
const xml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

export async function catalogModels() {
  const r = await fetch(WHOLE + 'modelos?select=modelo,mostrar_catalogo,variantes(activo,inventario_mayoreo(existencia),imagenes(url,orden))&activo=eq.true&order=modelo.asc', {
    headers: { apikey: WHOLE_KEY, Authorization: 'Bearer ' + WHOLE_KEY }, signal: AbortSignal.timeout(3000),
  });
  if (!r.ok) throw new Error('modelos ' + r.status);
  const rows = await r.json();
  return rows.filter((m) => m.mostrar_catalogo !== false).map((m) => {
    const vs = (m.variantes || []).filter((v) => v.activo !== false && [].concat(v.inventario_mayoreo || []).reduce((s, i) => s + Number(i?.existencia || 0), 0) > 0);
    const imgs = vs.map((v) => (v.imagenes || []).filter((i) => PHOTO.test(i.url)).sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999))[0]?.url).filter(Boolean);
    return { modelo: m.modelo, disponible: vs.length > 0, imgs: [...new Set(imgs)].slice(0, 5) };
  }).filter((m) => m.disponible);
}

export function buildSitemap(models) {
  const urls = [
    { loc: SITE + '/', priority: '1.0', changefreq: 'daily' },
    { loc: SITE + '/menudeo/', priority: '0.8', changefreq: 'daily' },
    ...models.map((m) => ({ loc: SITE + '/producto.html?modelo=' + encodeURIComponent(m.modelo), priority: '0.7', changefreq: 'weekly', imgs: m.imgs, modelo: m.modelo })),
  ];
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    urls.map((u) => '  <url>\n    <loc>' + xml(u.loc) + '</loc>\n    <changefreq>' + u.changefreq + '</changefreq>\n    <priority>' + u.priority + '</priority>\n' +
      (u.imgs || []).map((i) => '    <image:image><image:loc>' + xml(i) + '</image:loc><image:title>' + xml('Modelo ' + u.modelo + ' · Calzado Carola') + '</image:title></image:image>\n').join('') +
      '  </url>').join('\n') + '\n</urlset>\n';
}

export default async (request, context) => {
  try {
    const body = buildSitemap(await catalogModels());
    return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  } catch (_) {
    return context.next();
  }
};

export const config = { path: '/sitemap.xml' };
