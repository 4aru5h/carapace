/*
  The sample ledger, checked here in the browser: each entry's hash is worked out again and compared.
*/
const LEDGER = `${import.meta.env.BASE_URL}samples/carapace-sample-ledger.json`;
interface Entry { sequence: number; hash: string; previous_hash: string; steps: { change: string }[] }

export function proof(): void {
  document.querySelectorAll<HTMLElement>('[data-proof]').forEach(ledger);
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
