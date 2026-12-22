import { reduced, tick } from './motion';

/*
  The fake invoice. The visitor's own business name goes onto it, here in the page and nowhere else. A pile of copies
  flies out of the dark at them; with protection on, the pile is thrown back and the invoice is stamped.
*/
const COPIES = 10;

export function fake(): void {
  const root = document.querySelector<HTMLElement>('[data-fake]');
  const storm = root?.querySelector<HTMLElement>('[data-storm]'), out = root?.querySelector<HTMLElement>('[data-fake-out]');
  const input = root?.querySelector<HTMLInputElement>('[data-fake-name]'), button = root?.querySelector<HTMLButtonElement>('[data-fake-switch]');
  const who = root?.querySelector<HTMLElement>('[data-who]'), dom = root?.querySelector<HTMLElement>('[data-dom]'), policy = root?.querySelector<HTMLElement>('[data-policy]');
  if (!root || !storm || !out || !input || !button || !who || !dom || !policy) return;
  const names: HTMLElement[] = [];
  for (let i = 0; i < COPIES; i += 1) {
    const p = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span');
    b.textContent = who.textContent; s.textContent = '₹4,80,000';
    p.append(b, s); storm.append(p); names.push(b);
  }
  root.querySelector<HTMLElement>('[data-fake-try]')!.hidden = false;
  const idle = who.textContent ?? '';
  input.addEventListener('input', () => {
    const name = input.value.trim() || idle;
    const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').slice(0, 22) || 'yourbusiness';
    who.textContent = name; dom.textContent = `${slug}.in`;
    names.forEach(n => { n.textContent = name; });
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  button.addEventListener('click', () => {
    const on = root.classList.toggle('is-safe');
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'Turn it off again' : 'Turn protection on';
    policy.textContent = on ? 'reject' : 'none';
    out.textContent = on ? 'Refused. Your email now tells inboxes to reject fakes, and the big providers such as Gmail follow it.' : 'This is only an example. What you type stays on this page.';
    if (on) tick(30);
  });
  if (!reduced()) new IntersectionObserver(([e]) => root.classList.toggle('is-live', e.isIntersecting)).observe(root);
}
