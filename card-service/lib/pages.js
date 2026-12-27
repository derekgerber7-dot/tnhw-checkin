const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const CSS = `body{margin:0;background:#f5f6f7;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;line-height:1.5}
.card{max-width:420px;margin:24px auto;background:#fff;border:1px solid #d9dce0;border-radius:14px;padding:28px 24px;text-align:center}
.logo{display:block;margin:0 auto 28px;width:240px;max-width:85%}
.ic{width:96px;height:96px;border-radius:50%;margin:0 auto 14px;display:flex;align-items:center;justify-content:center}
.ok .ic{background:#1e7e34}.no .ic{background:#b3261e}.wait .ic{background:#5f6368}
h1{font-size:28px;margin:0 0 14px}.ok h1{color:#1e7e34}.no h1{color:#b3261e}
.who{font-size:24px;margin:0}.small{font-size:14px;color:#555}.foot{font-size:13px;color:#555;margin:26px 0 0}
.btn{display:block;background:#1a1a1a;color:#fff;text-decoration:none;border-radius:8px;padding:14px;margin-top:12px;font-weight:bold}
@media(max-width:460px){.card{margin:12px}}`;

const ICON = {
  ok: '<path d="M5 13l4.5 4.5L19 7"/>',
  no: '<path d="M6 6l12 12M18 6L6 18"/>',
  wait: '<path d="M12 6v7l4 2"/>',
};
const icon = (k) => `<div class="ic"><svg width="50" height="50" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg></div>`;

const page = (title, kind, body) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)}: Tara Neighbourhood Watch</title><style>${CSS}</style></head>
<body><main class="card ${kind}"><img class="logo" src="/assets/banner.png" alt="Tara Neighbourhood Watch">${body}</main></body></html>`;

export const validPage = (m, now) => page("Valid member", "ok", `${icon("ok")}<h1>Valid member</h1>
<p class="who">${esc(m.First_Name)} ${esc([...m.Last_Name][0])}.</p>
<p class="small">Member no. ${esc(m.Member_Number)}<br>Checked ${esc(now.toLocaleString("en-ZA", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Johannesburg" }))}</p>
<p class="foot">The name should match the card. For member discounts only. It isn't an ID or a patrol permit.</p>`);

export const invalidPage = () => page("Card not valid", "no", `${icon("no")}<h1>Card not valid</h1>
<p>Please don't give the member discount on this card.</p>
<p class="foot">The member can email finance@taranhw.co.za.</p>`);

export const scanAgainPage = () => page("Scan again", "wait", `${icon("wait")}<h1>Scan the card again</h1>
<p>The code on this card changes all the time, and this one is too old. Ask the member to open the card in Google Wallet, then scan it again. Don't accept a screenshot.</p>`);

export const errorPage = () => page("Can't check now", "wait", `${icon("wait")}<h1>We can't check right now</h1>
<p>This doesn't mean the card is bad. Please try again in a minute.</p>`);

export const linkDeadPage = () => page("Link not valid", "", `<h1>This link doesn't work any more</h1>
<p>It may have expired or been replaced. Please email finance@taranhw.co.za for a new one.</p>`);

export const addPage = (m, path, has) => page("Your membership card", "", `<h1>Your membership card</h1>
<p>Hello ${esc(m.First_Name)}. Open this page on your phone and choose your wallet.</p>
${has.apple ? `<a class="btn" href="${esc(path)}/apple.pkpass">iPhone: add to Apple Wallet</a>` : ""}
${has.google ? `<a class="btn" href="${esc(path)}/google">Android: add to Google Wallet</a>` : ""}
<p class="foot">This link is personal. Please don't forward it.</p>`);
