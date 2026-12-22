import { reduced, tick } from './motion';

/*
  The sample deliverables: a deck that scrolls sideways under the thumb, with an index above it, and a ledger
  check that runs here in the browser. Without scripts the deck still scrolls and every report is in the page.
*/
const LEDGER = `${import.meta.env.BASE_URL}samples/carapace-sample-ledger.json`;
interface Entry { sequence: number; hash: string; previous_hash: string; steps: { change: string }[] }

export function proof(): void {
  document.querySelectorAll<HTMLElement>('[data-proof]').forEach(root => { deck(root); ledger(root); });
}

function deck(root: HTMLElement): void {
  const track = root.querySelector<HTMLElement>('[data-deck]'), index = root.querySelector<HTMLElement>('[data-deck-index]');
  const slides = [...root.querySelectorAll<HTMLElement>('[data-slide]')];
  if (!track || !index) return;
  const buttons = [...index.querySelectorAll('button')];
  let at = 0;
  const mark = (i: number) => {
    if (i === at) return;
    at = i;
    buttons.forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    tick();
  };
  const go = (i: number) => {
    const s = slides[Math.min(slides.length - 1, Math.max(0, i))];
    track.scrollTo({ left: s.offsetLeft - track.offsetLeft - (track.clientWidth - s.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' });
  };
  index.hidden = false;
  buttons.forEach((b, i) => b.addEventListener('click', () => { go(i); mark(i); }));
  track.addEventListener('keydown', e => {
    if (e.target !== track || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault(); go(at + (e.key === 'ArrowRight' ? 1 : -1));
  });
  // the slide nearest the middle of the track is the current one, or the ends when the track rests there
  track.addEventListener('scroll', () => {
    const room = track.scrollWidth - track.clientWidth, mid = track.scrollLeft + track.clientWidth * (room > 0 ? track.scrollLeft / room : 0);
    let best = 0, d = Infinity;
    slides.forEach((s, i) => { const c = s.offsetLeft - track.offsetLeft + s.offsetWidth / 2, e = Math.abs(c - mid); if (e < d) { d = e; best = i; } });
    mark(best);
  }, { passive: true });
}

/** An entry's hash is the SHA-256 of its compact JSON with `hash` left blank, as Crucible writes it. */
async function digest(entry: Entry): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ ...entry, hash: '' })));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function ledger(root: HTMLElement): void {
  const out = root.querySelector<HTMLElement>('[data-verify-out]');
  if (!out) return;
  const check = async (tamper: boolean) => {
    const items = [...root.querySelectorAll<HTMLElement>('[data-entry]')];
    items.forEach(li => li.classList.remove('is-bad', 'is-ok'));
    out.textContent = 'Checking';
    try {
      const entries = await (await fetch(LEDGER)).json() as Entry[];
      if (tamper) entries[0].steps[0].change = entries[0].steps[0].change.replace('.env', '.example');
      let previous = 'genesis';
      let broken = 0;
      for (const entry of entries) {
        const real = await digest(entry);
        const ok = real === entry.hash && entry.previous_hash === previous;
        items.find(li => li.dataset.entry === String(entry.sequence))?.classList.add(ok ? 'is-ok' : 'is-bad');
        if (!ok && !broken) broken = entry.sequence;
        previous = real;
      }
      out.textContent = broken
        ? `Chain broken at entry ${broken}. One word changed, so its hash no longer matches.`
        : `Chain intact. ${entries.length} entries, each hash recomputed in your browser.`;
    } catch {
      out.textContent = "The ledger didn't load, or this browser can't hash it. Download it to check it yourself.";
    }
  };
  root.querySelector('[data-verify]')?.addEventListener('click', () => void check(false));
  root.querySelector('[data-tamper]')?.addEventListener('click', () => void check(true));
}
