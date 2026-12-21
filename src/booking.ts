/*
  Booking. Every "Book a free audit" link goes to /book; with scripts on it opens the same form in a drawer.
  The form posts to /api/book. If that fails, what was typed stays put and goes into an email draft instead.
*/
const TO = 'audit@4aru5h.in';

export function booking(): void {
  drawer();
  document.querySelectorAll<HTMLFormElement>('[data-booking]').forEach(form);
  document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach(copy);
}

function drawer(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-drawer]');
  if (!dialog || typeof dialog.showModal !== 'function') return;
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
  // the backdrop is the dialog itself, outside its inner box
  dialog.addEventListener('pointerdown', e => { if (e.target === dialog) dialog.close(); });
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
    const text = `Website: ${data.website}\nStack: ${data.stack || 'not sure'}\n\n${data.notes ?? ''}`;
    const href = `mailto:${TO}?subject=${encodeURIComponent('Free security audit')}&body=${encodeURIComponent(text)}`;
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
