import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/*
  A static site of a few pages, everything bundled into dist/ with hashed names.
  No inline scripts or styles end up in the HTML, so the strict CSP in vercel.json holds
  (the JSON-LD blocks are data, which a CSP does not cover).
*/
const PAGES = ['index', 'book', 'samples', 'security', 'privacy', 'terms', 'thanks', '404'];
const read = (path: string) => readFileSync(resolve(import.meta.dirname, path), 'utf8');

/** Fills `<!-- include name key="value" -->` from partials/, and `{{key}}` from those values. */
function include(html: string, values: Record<string, string>): string {
  return html
    .replace(/<!-- include ([\w-]+)((?:\s+[\w-]+="[^"]*")*) -->/g, (_, name: string, list: string) => {
      const own = Object.fromEntries([...list.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
      return include(read(`partials/${name}.html`), { ...values, ...own });
    })
    .replace(/\{\{([\w.]+)\}\}/g, (whole, key: string) => {
      if (!(key in values)) throw new Error(`No value for ${whole}`);
      return values[key];
    });
}

/** Search engines get the questions exactly as the page prints them. */
function structured(html: string): string {
  const text = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim();
  const faq = [...html.matchAll(/<details[^>]*><summary>(?:<span>.*?<\/span>)?(.*?)<\/summary><p>(.*?)<\/p>/g)]
    .map(m => ({ '@type': 'Question', name: text(m[1]), acceptedAnswer: { '@type': 'Answer', text: text(m[2]) } }));
  const site = 'https://www.carapacesystems.com/';
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${site}#org`, name: 'Carapace', url: site, logo: `${site}icon-512.png`, email: 'audit@carapacesystems.com', founder: { '@type': 'Person', name: 'Aarush Sharma', url: 'https://4aru5h.in' }, sameAs: ['https://github.com/4aru5h/caliper-lite'] },
      { '@type': 'ProfessionalService', '@id': `${site}#service`, name: 'Carapace', telephone: '+91-9942246362', url: site, image: `${site}og.png`, email: 'audit@carapacesystems.com', parentOrganization: { '@id': `${site}#org` }, address: { '@type': 'PostalAddress', addressLocality: 'Mumbai', addressCountry: 'IN' }, areaServed: 'IN', description: 'Security checks and fixes for websites, email domains and office networks.' },
      { '@type': 'FAQPage', '@id': `${site}#faq`, mainEntity: faq },
    ],
  };
  return html.replace('</head>', `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n</head>`);
}

function pages(): Plugin {
  return {
    name: 'carapace-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        // the hero quotes the last Caliper run on this site, so the two can't disagree
        const self = JSON.parse(read('public/self-check.json'));
        const out = include(html, { grade: self.posture.grade, score: String(self.posture.score), checked: new Date(self.scanned_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }), exposed: String(self.exposed_files.found), tls: self.tls.replace('TLSv', 'TLS '), csp: self.csp });
        return ctx.path === '/index.html' ? structured(out) : out;
      },
    },
    configureServer(server) {
      server.watcher.add(resolve(import.meta.dirname, 'partials'));
      server.watcher.on('change', file => { if (/partials|self-check/.test(file)) server.ws.send({ type: 'full-reload' }); });
    },
  };
}

export default defineConfig({
  appType: 'mpa',
  plugins: [pages()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    modulePreload: { polyfill: false },
    rollupOptions: { input: Object.fromEntries(PAGES.map(p => [p, resolve(import.meta.dirname, `${p}.html`)])) },
  },
});
