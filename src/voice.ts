import { reduced, tick } from './motion';

/*
  Two voices, one page. An owner reads class="o", a developer reads class="d". Switching sweeps the blue line down the
  screen: above it the new voice, below it the old one. A view transition does the work where the browser has
  them; elsewhere, and under reduced motion, the words simply change.
*/
type Voice = 'owner' | 'dev';
const root = document.documentElement;
const listeners: (() => void)[] = [];
export const isDev = (): boolean => root.dataset.voice === 'dev';
export const onVoice = (fn: () => void): void => { listeners.push(fn); };

function apply(v: Voice): void {
  root.dataset.voice = v;
  document.querySelectorAll<HTMLElement>('[data-voice-switch] [data-voice-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.voiceSet === v)));
  listeners.forEach(fn => fn());
}

/** Swap without a sweep: for a link that lands inside the technical section. */
export function setVoice(v: Voice): void { if (root.dataset.voice !== v) apply(v); }

export async function sweepTo(v: Voice, land?: string): Promise<void> {
  if (root.dataset.voice === v) return;
  const swap = () => {
    apply(v);
    const target = land ? document.getElementById(land) : null;
    if (target) {
      scrollTo({ top: land === 'top' ? 0 : target.getBoundingClientRect().top + scrollY, behavior: 'instant' });
      target.tabIndex = -1; target.style.outline = 'none'; target.focus({ preventScroll: true });
    }
  };
  tick(14);
  if (reduced() || !document.startViewTransition) { swap(); return; }
  root.classList.add('is-sweeping');
  try {
    // two frames inside the change, so the shell has drawn its new look before the line passes it
    await document.startViewTransition(async () => { swap(); await new Promise(r => setTimeout(r, 60)); }).finished;
  } catch { /* skipped by the browser; the words have changed all the same */ }
  root.classList.remove('is-sweeping');
}

export function voice(): void {
  const byHash = () => { if (/^#(technical|instruments)$/.test(location.hash)) { setVoice('dev'); document.getElementById(location.hash.slice(1))?.scrollIntoView(); } };
  root.dataset.voice = 'owner';
  document.querySelectorAll<HTMLElement>('[data-voice-switch], .back[data-voice-set]').forEach(el => { el.hidden = false; });
  document.querySelectorAll<HTMLButtonElement>('[data-voice-set]').forEach(b => b.addEventListener('click', () => void sweepTo(b.dataset.voiceSet as Voice, b.dataset.voiceTo)));
  byHash();
  addEventListener('hashchange', byHash);
}
