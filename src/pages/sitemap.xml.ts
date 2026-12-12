import type { APIRoute } from 'astro';

/** Every indexable page (today only "/"). The 404 page is not listed. */
export const PAGES = ['/'];

export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL('https://tamer196.github.io');
  const urls = PAGES.map((p) => `  <url><loc>${new URL(p, base).href}</loc></url>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
