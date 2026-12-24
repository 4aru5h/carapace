/*
  POST /api/book: sends an audit request to audit@carapacesystems.com through Brevo.

  Set BREVO_API_KEY in the Vercel project. BOOKING_FROM is optional: a bare address on a domain authenticated in
  Brevo. Without a key the answer is 503 and the form offers email instead, so no request is lost silently.
  Nothing a visitor writes is logged or stored here.
*/
declare const process: { env: Record<string, string | undefined> };

const TO = 'audit@carapacesystems.com';
const MANAGERS = ['The owner', 'Someone on the team', 'An agency or freelancer', 'Not sure'];
const MAX_BYTES = 10_000;

interface Booking { name: string; website: string; email: string; phone: string; manager: string; notes: string }

/** One line of text: no control characters, so nothing can break out of a mail header. */
const line = (v: unknown, max: number) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim().slice(0, max);

export function parse(input: Record<string, unknown>): Booking | string {
  const name = line(input.name, 100);
  if (!name) return 'Enter your name.';
  const typed = line(input.website, 200);
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`); } catch { return 'Enter a website address, such as yourcompany.in.'; }
  if (!/^[^\s.]+(\.[^\s.]+)+$/.test(url.hostname) || url.username) return 'Enter a website address, such as yourcompany.in.';
  const email = line(input.email, 200);
  if (!/^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@<>(),;:"[\]\\]{2,}$/.test(email)) return 'Enter a valid email address for the reply.';
  const phone = line(input.phone, 30);
  if (phone && !/^[+(\d][\d\s().-]{6,}$/.test(phone)) return 'Check the phone number, or leave it empty.';
  const manager = line(input.manager, 40);
  const notes = (typeof input.notes === 'string' ? input.notes : '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 1500);
  return { name, website: url.origin + (url.pathname === '/' ? '' : url.pathname), email, phone, manager: MANAGERS.includes(manager) ? manager : '', notes };
}

const escape = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

async function send(b: Booking): Promise<boolean> {
  const key = process.env.BREVO_API_KEY?.trim();
  if (!key) { console.error('booking: BREVO_API_KEY is not set'); return false; }
  const text = `Name: ${b.name}\nWebsite: ${b.website}\nEmail: ${b.email}\nPhone: ${b.phone || 'not given'}\nWebsite looked after by: ${b.manager || 'not given'}\n\nTime or notes:\n${b.notes || 'none'}\n\nNot an authorization to scan. Send the authorization page first.\n`;
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        sender: { name: 'Carapace website', email: process.env.BOOKING_FROM?.trim() || 'website@4aru5h.in' },
        to: [{ email: TO }],
        replyTo: { email: b.email, name: b.name.slice(0, 70) },
        subject: `Check request: ${new URL(b.website).hostname}`,
        // Brevo asks for an HTML body; what a visitor typed goes into it escaped
        htmlContent: `<html><body><pre style="font:16px/1.5 sans-serif;white-space:pre-wrap">${escape(text)}</pre></body></html>`,
        textContent: text,
      }),
    });
    if (!res.ok) {
      // the short code only: Brevo's message can repeat what was typed
      const code = await res.json().then((e: { code?: unknown }) => String(e?.code ?? '').slice(0, 40), () => '');
      console.error(`booking: Brevo answered ${res.status} ${code}`);
    }
    return res.ok;
  } catch (e) {
    console.error(`booking: ${e instanceof Error ? e.name : 'failed'}`);
    return false;
  }
}

export async function POST(request: Request): Promise<Response> {
  const form = !(request.headers.get('content-type') ?? '').includes('application/json');
  // a page without scripts posts the form itself and gets sent on to /thanks, or back to /book
  const answer = (status: number, error?: string) => (form
    ? new Response(null, { status: 303, headers: { Location: error ? '/book#not-sent' : '/thanks' } })
    : Response.json(error ? { ok: false, error } : { ok: true }, { status, headers: { 'Cache-Control': 'no-store' } }));

  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (origin && host && origin.replace(/^https?:\/\//, '') !== host) return answer(403, 'Send this from the Carapace website.');

  const body = await request.text();
  if (body.length > MAX_BYTES) return answer(413, 'That is too long to send. Shorten the notes.');
  let input: Record<string, unknown>;
  try { input = form ? Object.fromEntries(new URLSearchParams(body)) : JSON.parse(body); } catch { return answer(400, 'The form could not be read.'); }
  if (!input || typeof input !== 'object') return answer(400, 'The form could not be read.');
  // only a bot fills the hidden field; it is told all went well
  if (input.fax) return answer(200);

  const booking = parse(input);
  if (typeof booking === 'string') return answer(422, booking);
  return (await send(booking)) ? answer(200) : answer(503, 'unavailable');
}
