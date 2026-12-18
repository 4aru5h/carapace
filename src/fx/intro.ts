import { reduced } from '../motion';

/*
  The opening, once a session. Before the page asks to look at your business, it looks at itself: real
  requests from your browser to this very site for the files bots try first, each with its real status and
  time, then a read of this page's own security headers. Then the shell's two halves part at the seam.
  Any key, click, scroll or touch opens it at once; it never takes more than about four seconds.
*/

const PROBES = ['/.env', '/.git/config', '/backup.sql', '/wp-login.php'];
const HEADERS: [string, string][] = [
  ['content-security-policy', 'csp'], ['strict-transport-security', 'hsts'],
  ['x-content-type-options', 'nosniff'], ['x-frame-options', 'frame'],
];
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export function intro(): Promise<void> {
  const el = document.querySelector<HTMLElement>('[data-intro]');
  if (!el) return Promise.resolve();
  let seen = false;
  try { seen = sessionStorage.getItem('carapace:intro') === '1'; sessionStorage.setItem('carapace:intro', '1'); } catch { /* private mode */ }
  if (reduced() || seen || location.hash) { el.remove(); return Promise.resolve(); }

  const root = document.documentElement;
  const lines = el.querySelector<HTMLOListElement>('[data-intro-lines]');
  const sum = el.querySelector<HTMLElement>('[data-intro-sum]');
  const host = el.querySelector<HTMLElement>('[data-intro-host]');
  if (host) host.textContent = location.host;
  el.hidden = false;
  root.classList.add('is-intro');
  const ctl = new AbortController();

  return new Promise(resolve => {
    let opened = false;
    const open = () => {
      if (opened) return;
      opened = true;
      ctl.abort();
      el.classList.add('is-open');
      root.classList.remove('is-intro');
      ['keydown', 'pointerdown', 'wheel', 'touchstart'].forEach(t => removeEventListener(t, open));
      setTimeout(resolve, 380);
      setTimeout(() => el.remove(), 1700);
    };
    ['keydown', 'pointerdown', 'wheel', 'touchstart'].forEach(t => addEventListener(t, open, { passive: true }));
    setTimeout(open, 4600);

    const row = (cells: [string, string][]) => {
      const li = document.createElement('li');
      cells.forEach(([cls, text]) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; li.append(s); });
      lines?.append(li);
      return li;
    };

    (async () => {
      let exposed = 0;
      for (const path of PROBES) {
        const li = row([['m', 'GET'], ['p', path], ['s', '···'], ['t', ''], ['v', '']]);
        const t0 = performance.now();
        let status = -1, verdict = 'no answer', hot = false;
        try {
          const res = await fetch(path, { cache: 'no-store', redirect: 'manual', signal: ctl.signal });
          status = res.status;
          const type = res.headers.get('content-type') ?? '';
          if (res.type === 'opaqueredirect') verdict = 'redirected';
          else if (status >= 400) verdict = 'closed';
          else if (status === 200 && type.includes('text/html')) verdict = 'not served';
          else if (status === 200) { verdict = 'exposed'; hot = true; exposed += 1; }
        } catch { if (opened) return; }
        const ms = Math.round(performance.now() - t0);
        const [, , s, t, v] = li.children;
        s.textContent = status > 0 ? String(status) : '—';
        t.textContent = `${ms} ms`;
        v.textContent = verdict;
        li.classList.add(hot ? 'is-hot' : 'is-ok');
        await sleep(Math.max(0, 170 - ms));
        if (opened) return;
      }
      try {
        const res = await fetch('/', { method: 'HEAD', cache: 'no-store', signal: ctl.signal });
        const set = HEADERS.filter(([h]) => res.headers.has(h)).map(([, n]) => n);
        const li = row([['m', 'HEAD'], ['p', '/ headers'], ['s', `${set.length}/4`], ['t', ''], ['v', set.length ? set.join(' ') : 'none set']]);
        li.classList.add(set.length === 4 ? 'is-ok' : 'is-hot');
      } catch { if (opened) return; }
      await sleep(220);
      if (sum) sum.textContent = exposed ? `${exposed} exposed. We would fix that first.` : 'Nothing exposed. Opening the shell.';
      await sleep(620);
      open();
    })();
  });
}
