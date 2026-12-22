// Turns a Caliper scan of this site into public/self-check.json, which the hero quotes and links to.
//   caliper scan https://www.carapacesystems.com --authorized-by "<your name>" --auth-ref "Own site" -o self.caliper.json --nerd
//   node scripts/self-check.mjs self.caliper.json <path to caliper>
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const [file, caliper = 'caliper'] = process.argv.slice(2);
if (!file) throw new Error('usage: node scripts/self-check.mjs <project.caliper.json> [caliper]');
const project = JSON.parse(readFileSync(file, 'utf8'));
const site = project.websites[0], { scan } = site;
if (!site.target.base_url.startsWith('https://www.carapacesystems.com')) throw new Error('That is not a scan of www.carapacesystems.com');
const shown = execFileSync(caliper, ['show', file], { encoding: 'utf8' });
const posture = shown.match(/(\d+)\/100\s+(A\+|[A-F])/);
if (!posture) throw new Error('No score in the output of caliper show');

const open = project.findings.filter(f => f.presence !== 'gone' && f.status !== 'dismissed');
const page = scan.pages.find(p => p.url === site.target.base_url);
const header = name => page?.headers.some(h => h.name.toLowerCase() === name) ?? false;
const refused = scan.pages.filter(p => p.status === 403).length;
const out = {
  site: 'https://www.carapacesystems.com',
  scanned_at: scan.finished_at.slice(0, 19) + 'Z',
  tool: execFileSync(caliper, ['--version'], { encoding: 'utf8' }).trim(),
  scope: 'website only; email and network not included',
  posture: { score: Number(posture[1]), grade: posture[2] },
  open_findings: open.map(f => ({ title: f.title, cvss: f.cvss ?? 'informational' })),
  exposed_files: { found: open.filter(f => f.id.startsWith('exposure.')).length },
  tls: scan.tls?.protocol ?? 'unknown',
  csp: header('content-security-policy') ? 'CSP enforced' : 'no CSP',
  notes: [
    ...scan.coverage_warnings,
    ...(refused ? [`The host's firewall refused ${refused} of the requests, which counts as not exposed.`] : []),
  ],
};
writeFileSync('public/self-check.json', JSON.stringify(out, null, 2) + '\n');
console.log(out);
