/*
  POST /api/book: sends an audit request to audit@4aru5h.in through Resend.

  Set RESEND_API_KEY in the Vercel project. BOOKING_FROM is optional and must be on a domain verified in
  Resend. Without a key the answer is 503 and the form offers email instead, so no request is lost silently.
  Nothing a visitor writes is logged or stored here.
*/
declare const process: { env: Record<string, string | undefined> };

const TO = 'audit@4aru5h.in';
const MANAGERS = ['I do', 'Someone on my team', 'An agency or freelancer', 'Not sure'];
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
  if (!/^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@<>(),;:"[\]\\]{2,}$/.test(email)) return 'Enter an email address I can reply to.';
  const phone = line(input.phone, 30);
  if (phone && !/^[+\d][\d\s().-]{6,}$/.test(phone)) return 'Check the phone number, or leave it empty.';
  const manager = line(input.manager, 40);
  const notes = (typeof input.notes === 'string' ? input.notes : '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 1500);
  return { name, website: url.origin + (url.pathname === '/' ? '' : url.pathname), email, phone, manager: MANAGERS.includes(manager) ? manager : '', notes };
}

async function send(b: Booking): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.error('booking: RESEND_API_KEY is not set'); return false; }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from: process.env.BOOKING_FROM || 'Carapace website <website@4aru5h.in>',
        to: [TO],
        reply_to: b.email,
        subject: `Check request: ${new URL(b.website).hostname}`,
        text: `Name: ${b.name}\nWebsite: ${b.website}\nEmail: ${b.email}\nPhone: ${b.phone || 'not given'}\nWebsite looked after by: ${b.manager || 'not given'}\n\nTime or notes:\n${b.notes || 'none'}\n\nNot an authorization to scan. Send the authorization page first.\n`,
      }),
    });
    if (!res.ok) console.error(`booking: Resend answered ${res.status}`);
    return res.ok;
  } catch (e) {
    console.error(`booking: ${e instanceof Error ? e.name : 'failed'}`);
    return false;
  }
}

export async function POST(request: Request): Promise<Response> {
  const form = !(request.headers.get('content-type') ?? '').includes('application/json');
  // a page without scripts posts the form itself and gets sent back to /book
  const answer = (status: number, error?: string) => (form
    ? new Response(null, { status: 303, headers: { Location: error ? '/book#not-sent' : '/book#sent' } })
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
