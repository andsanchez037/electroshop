import { site } from '../data/site-seo';

export const GET = () => new Response(site.index ? `User-agent: *\nDisallow: /admin\nDisallow: /checkout\nDisallow: /carrito\nDisallow: /pedido\nDisallow: /producto?\nDisallow: /.netlify/\nDisallow: /commerce-settings.json\nSitemap: ${site.origin}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n', {
  headers: { 'content-type': 'text/plain; charset=utf-8' },
});
