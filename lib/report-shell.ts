import { toast } from 'sonner';
import DOMPurify from 'dompurify';

/**
 * HTML-escape a value for interpolation into report markup.
 *
 * The reports assemble their HTML by raw `${...}` interpolation of user text, and there was no
 * escaping anywhere in the frontend. `sanitizeReportHtml` below is the guarantee; this is the
 * defence in depth at the data boundary, so a value is already inert before it reaches the template.
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * The two behaviours every report's chrome relies on. They are DEVELOPER-authored fixed strings
 * (22 print buttons, 21 close buttons, and a 5-minute auto-close timer), never derived from data —
 * which is the only reason it is safe to preserve them across sanitization.
 */
const PRINT_HANDLER = /onclick="window\.print\(\)"/g;
const CLOSE_HANDLER = /onclick="window\.close\(\)"/g;
const STYLE_BLOCK = /<style\b[^>]*>[\s\S]*?<\/style>/gi;
const AUTO_CLOSE_MS = 300000;

/**
 * Strip everything executable from an assembled report before it is written to a window.
 *
 * WHY THIS EXISTS: `openPrintWindow` opens a window that INHERITS THIS ORIGIN and then
 * `document.write`s a string built by raw interpolation of user text. Any user who can file a ticket
 * could put `<img src=x onerror="...">` in its description; the moment an admin exported that
 * ticket, the payload ran with access to `localStorage` — where `lib/api.ts` keeps a 7-day JWT.
 *
 * WHY IT IS NOT A PLAIN SANITIZE: the reports legitimately contain `<script>` and `onclick`. A naive
 * `DOMPurify.sanitize` removes those too, so every report would lose its Print and Close buttons and
 * its auto-close timer. So the two known-safe handlers are converted to data attributes FIRST, then
 * everything still executable is removed, then the behaviours are re-bound from trusted code in
 * `openPrintWindow`. An attacker's text cannot abuse that rewrite: the only thing it can produce is
 * an inert `data-report-action` attribute.
 *
 * `WHOLE_DOCUMENT` keeps `<html>`, `<head>` and the per-report `<style>` block intact — the 7 print
 * CSS variants are not byte-identical and changing what TYJ prints is a behaviour change, not a fix.
 */
export function sanitizeReportHtml(html: string): { clean: string; wantsAutoClose: boolean } {
  const wantsAutoClose = /<script>[\s\S]*window\.close\(\)[\s\S]*<\/script>/.test(html);

  const marked = html
    .replace(PRINT_HANDLER, 'data-report-action="print"')
    .replace(CLOSE_HANDLER, 'data-report-action="close"');

  // The print CSS is carried ACROSS sanitization rather than through it.
  //
  // Measured, not assumed: DOMPurify drops the whole <style> element for the real report stylesheets
  // (3,784 chars in the ticket report) even with `ADD_TAGS: ['style']`, while preserving a trivial
  // one — its CSS parser rejects them. Sanitizing through it would print every TYJ report unstyled,
  // and the 7 print-CSS variants are not byte-identical, so that is a behaviour change, not a fix.
  //
  // Only <style> inside <head> is lifted. That is the discriminator that makes this safe: the report
  // generators emit their stylesheet in <head> and interpolate NO data into it (verified across all
  // 23 generators — zero contain `${` between <style> and </style>), whereas anything an attacker
  // plants arrives as record data and is rendered in <body>, where it stays subject to sanitizing.
  const headEnd = marked.indexOf('</head>');
  const head = headEnd === -1 ? '' : marked.slice(0, headEnd);
  const trustedStyles = head.match(STYLE_BLOCK) ?? [];
  const stripped = headEnd === -1
    ? marked
    : head.replace(STYLE_BLOCK, '') + marked.slice(headEnd);

  // `style` is FORBIDDEN here, not merely unlisted. DOMPurify allows simple <style> through, so an
  // attacker who plants `<style>body{background:url('http://collector/')}</style>` in a record field
  // gets a live outbound request from a printed compliance document — measured, it fired. The trusted
  // stylesheet is re-attached below, so nothing legitimate needs a <style> to survive this step.
  // `link` and `base` go for the same reason: both fetch or redirect without any script.
  let clean = DOMPurify.sanitize(stripped, {
    WHOLE_DOCUMENT: true,
    ADD_ATTR: ['data-report-action'],
    FORBID_TAGS: ['style', 'link', 'base'],
  });

  if (trustedStyles.length > 0) {
    const css = trustedStyles.join('\n');
    clean = clean.includes('</head>') ? clean.replace('</head>', `${css}</head>`) : css + clean;
  }

  return { clean, wantsAutoClose };
}

/**
 * Opens a generated report in a print window.
 *
 * This is the same six lines that were copy-pasted into 25 call sites across 23 report components:
 *
 *     const w = window.open('about:blank', '_blank')
 *     if (w) { w.document.write(html); w.document.close() }
 *
 * Extracting it is byte-neutral EXCEPT for one deliberate fix: only 1 of the 25 sites handled a blocked
 * popup. In the other 24, if the browser blocked the window, the report silently did nothing — the user
 * clicked "Export" and got no window, no error, no feedback. Now every report says so.
 *
 * It does NOT touch the report HTML. The 7 print-CSS variants stay inside each component: they are not
 * byte-identical, so folding them into one stylesheet would change what TYJ actually prints.
 */
export function openPrintWindow(html: string): Window | null {
  const win = window.open('about:blank', '_blank');

  if (!win) {
    toast.error('Popup Blocked', {
      description: 'Allow popups for this site to open the report.',
    });
    return null;
  }

  writeSanitizedReport(win, html);
  return win;
}

/**
 * Write a sanitized report into an already-open window and restore its chrome.
 *
 * Separate from `openPrintWindow` because two reports must open their window SYNCHRONOUSLY, before
 * the HTML exists: `employee-performance-report` awaits chart capture first, and
 * `calendar-report-generator` keeps a download fallback. They call this directly, so every path that
 * writes a report goes through the same sanitizer and none can forget it.
 *
 * FAILS CLOSED. If DOMPurify reports the environment unsupported it would return the input
 * unchanged, i.e. silently no protection — so the report is refused instead. This cannot happen in a
 * real browser; it is here so the failure is loud rather than invisible.
 */
export function writeSanitizedReport(win: Window, html: string): void {
  if (!DOMPurify.isSupported) {
    toast.error('Report blocked', {
      description: 'This browser cannot safely render the report. Please use a current browser.',
    });
    win.close();
    return;
  }

  const { clean, wantsAutoClose } = sanitizeReportHtml(html);

  win.document.write(clean);
  win.document.close();

  // Re-bind the chrome that sanitization removed. These listeners are attached from HERE — trusted
  // code — rather than restored as inline attributes, so nothing executable comes back from the
  // report string itself.
  win.document.querySelectorAll<HTMLElement>('[data-report-action]').forEach((el) => {
    const action = el.getAttribute('data-report-action');
    if (action === 'print') el.addEventListener('click', () => win.print());
    if (action === 'close') el.addEventListener('click', () => win.close());
  });

  if (wantsAutoClose) {
    win.setTimeout(() => {
      if (!win.closed) win.close();
    }, AUTO_CLOSE_MS);
  }
}

/**
 * Put each item of an INLINE numbered list on its own line for printing.
 *
 * Operators type "1. Regulator rope : 45mm 2. Main Wheel bearing in good condition. 3. ..." into a
 * single-line field. The report CSS uses `white-space: pre-wrap`, which faithfully preserves the
 * newlines that are not there — so a nine-item inspection printed as one run-on paragraph.
 *
 * This reformats the operator's text, which is why it is deliberately conservative. It:
 *  - requires at least TWO markers, so a lone "1." inside prose is left alone;
 *  - requires whitespace AFTER the dot, so decimals ("2.5mm", "165.4") can never match;
 *  - only collapses horizontal whitespace, so text the operator already broke stays as typed;
 *  - keeps their own numbering rather than renumbering, so a list starting at "3." still reads "3."
 *
 * Returns the input unchanged when it is not an inline list.
 */
export function formatNumberedList(text: string | null | undefined): string {
  if (!text) return '';
  const markers = text.match(/(?:^|\s)\d{1,2}\.\s/g);
  if (!markers || markers.length < 2) return text;
  return text.replace(/([^\n\s])[ \t]+(?=\d{1,2}\.\s)/g, '$1\n');
}

/**
 * A report cell's value, or "N/A" when the field is absent.
 *
 * Reports build their HTML by string interpolation, and `${ticket.subject}` on an absent field
 * prints the literal word **"undefined"** into a document that goes to the client. That was
 * visible on a real ticket report: `Subject | undefined`.
 *
 * Empty strings and whitespace count as absent too — a blank cell reads as "we forgot to print
 * something", where "N/A" reads as "there was nothing to print". `0` and `false` are NOT absent
 * and must survive, which is why this is not a plain `||`.
 */
export function orNA(value: unknown): string {
  if (value === null || value === undefined) return 'N/A';
  const s = String(value);
  if (s.trim() === '' || s === 'undefined' || s === 'null') return 'N/A';
  // Escaped here as well as centrally: this helper is applied to raw scalar cells carrying user
  // text, so escaping at the point of use means the value is inert before it is ever concatenated.
  return escapeHtml(s);
}
