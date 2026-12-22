/*
  Booking. Every "Book a free check" link goes to /book; with scripts on it opens the same form in a drawer.
  The form posts to /api/book. If that fails, what was typed stays put and goes into an email draft instead.
*/
const TO = 'audit@carapacesystems.com';

export function booking(): void {
  drawer();
  quick();
  document.querySelectorAll<HTMLFormElement>('[data-booking]').forEach(form);
  document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach(copy);
}

function toForm(site: string): boolean {
  const form = document.querySelector<HTMLFormElement>('main [data-booking]');
  const field = form?.querySelector<HTMLInputElement>('[name="website"]');
  if (!form || !field) return false;
  if (site) field.value = site;
  form.scrollIntoView({ block: 'center' });
  form.querySelector<HTMLInputElement>('[name="name"]')?.focus({ preventScroll: true });
  return true;
}

function drawer(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-drawer]');
  if (!dialog || typeof dialog.showModal !== 'function') {
    // the booking page holds the form itself: go to it, and keep what was typed
    if (document.querySelector('main [data-booking]')) document.addEventListener('click', e => { if ((e.target as Element).closest('a[data-book]')) { e.preventDefault(); toForm(''); } });
    return;
  }
  document.addEventListener('click', e => {
    const link = (e.target as Element).closest('a[data-book]');
    if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    dialog.showModal();
    document.documentElement.classList.add('is-locked');
    dialog.querySelector<HTMLInputElement>('input:not([tabindex="-1"])')?.focus();
  });
  dialog.addEventListener('close', () => document.documentElement.classList.remove('is-locked'));
  dialog.querySelector('[data-drawer-close]')?.addEventListener('click', () => dialog.close());
  // pull the sheet down by its grip to put it away
  const grip = dialog.querySelector<HTMLElement>('[data-grip]');
  let y0: number | null = null;
  grip?.addEventListener('pointerdown', e => { y0 = e.clientY; grip.setPointerCapture(e.pointerId); dialog.style.transition = 'none'; });
  grip?.addEventListener('pointermove', e => { if (y0 !== null) dialog.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
  const drop = (e: PointerEvent) => {
    if (y0 === null) return;
    const far = e.type === 'pointerup' && e.clientY - y0 > 90;
    y0 = null; dialog.style.transition = ''; dialog.style.transform = '';
    if (far) dialog.close();
  };
  grip?.addEventListener('pointerup', drop); grip?.addEventListener('pointercancel', drop);
  // the backdrop is the dialog itself, outside its inner box
  dialog.addEventListener('pointerdown', e => { if (e.target === dialog) dialog.close(); });
}

/** The address typed at the foot of the page carries over into the sheet. */
function quick(): void {
  document.querySelectorAll<HTMLFormElement>('[data-quick]').forEach(el => el.addEventListener('submit', e => {
    const dialog = document.querySelector<HTMLDialogElement>('[data-drawer]');
    const site = dialog?.querySelector<HTMLInputElement>('[name="website"]');
    const typed = el.querySelector('input')?.value ?? '';
    if (toForm(typed)) { e.preventDefault(); return; }
    if (!dialog || !site || typeof dialog.showModal !== 'function') return;
    e.preventDefault();
    site.value = typed;
    dialog.showModal();
    document.documentElement.classList.add('is-locked');
    dialog.querySelector<HTMLInputElement>('[name="name"]')?.focus();
  }));
}

function form(el: HTMLFormElement): void {
  const box = el.parentElement;
  const status = el.querySelector<HTMLElement>('[data-status]');
  const label = el.querySelector<HTMLElement>('[data-submit-label]');
  const button = el.querySelector<HTMLButtonElement>('[type="submit"]');
  const done = box?.querySelector<HTMLElement>('[data-done]');
  const mail = box?.querySelector<HTMLAnchorElement>('[data-mailto]');
  if (!status || !label || !button || !done) return;
  const idle = label.textContent;
  el.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;
    const data = Object.fromEntries(new FormData(el)) as Record<string, string>;
    button.disabled = true;
    label.textContent = 'Sending';
    status.textContent = '';
    let problem = '';
    try {
      const res = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(15000) });
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { error?: string } | null;
        problem = body?.error && body.error !== 'unavailable' ? body.error : 'down';
      }
    } catch { problem = 'down'; }
    button.disabled = false;
    label.textContent = idle;
    if (!problem) {
      el.hidden = true;
      done.hidden = false;
      done.focus();
      return;
    }
    if (problem !== 'down') { status.textContent = problem; return; }
    const text = `Name: ${data.name}\nWebsite: ${data.website}\nPhone: ${data.phone || 'not given'}\nWebsite looked after by: ${data.manager || 'not given'}\n\n${data.notes ?? ''}`;
    const href = `mailto:${TO}?subject=${encodeURIComponent('Free security check')}&body=${encodeURIComponent(text)}`;
    if (mail) mail.href = href;
    const link = document.createElement('a');
    link.href = href;
    link.textContent = 'Open it as an email';
    status.replaceChildren("That didn't send. What you typed is still here. ", link, ` or write to ${TO}.`);
  });
}

function copy(button: HTMLButtonElement): void {
  const idle = button.textContent;
  button.addEventListener('click', async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(button.dataset.copy ?? ''); } catch { ok = false; }
    button.textContent = ok ? 'Copied' : 'Select and copy';
    setTimeout(() => { button.textContent = idle; }, 1800);
  });
}
