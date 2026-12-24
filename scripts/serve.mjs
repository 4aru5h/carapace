// Serves dist/ on 127.0.0.1 with the same headers vercel.json sets, so the built site can be checked
// locally (for example with `caliper audit http://127.0.0.1:4174`) before it is deployed.
//   node scripts/serve.mjs [port]
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));

const root = resolve(here, 'dist');
const port = Number(process.argv[2] || 4174);
const config = JSON.parse(await readFile(join(here, 'vercel.json'), 'utf8'));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.pdf': 'application/pdf', '.sarif': 'application/json',
};

// vercel.json sources are path patterns like "/(.*)" and "/assets/(.*)"
const rules = config.headers.map(rule => ({ re: new RegExp(`^${rule.source}$`), headers: rule.headers }));

// the booking function, run as Vercel would (Node strips the types)
const { POST } = await import('../api/book.ts');
async function api(req, res) {
  if (req.method !== 'POST') { res.writeHead(405).end(); return; }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const answer = await POST(new Request(`http://${req.headers.host}${req.url}`, { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }));
  res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname === '/api/book') { await api(req, res); return; }
  let path = normalize(join(root, decodeURIComponent(url.pathname)));
  if (path !== root && !path.startsWith(root + sep)) { res.writeHead(400).end(); return; }
  try {
    // a folder without an index gives way to the page of the same name: /samples is samples.html
    if ((await stat(path)).isDirectory()) path = existsSync(join(path, 'index.html')) ? join(path, 'index.html') : `${path}.html`;
  } catch {
    // clean URLs: /page serves /page.html, as on Vercel
    path = `${path}.html`;
  }
  for (const rule of rules) if (rule.re.test(url.pathname)) for (const h of rule.headers) res.setHeader(h.key, h.value);
  try {
    const body = await readFile(path);
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(await readFile(join(root, '404.html')));
  }
}).listen(port, '127.0.0.1', () => console.log(`dist/ on http://127.0.0.1:${port} with vercel.json's headers`));
