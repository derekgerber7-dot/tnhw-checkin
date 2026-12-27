// Shared by the member's card, the store's check page and the publishing script (card-service/scripts/publish-cards.js).
//
// Each member's link holds one secret (32 hex characters, Member Card Code in the CRM). Everything else is worked out from it:
//   code     goes in the QR. It finds and unlocks the store's view of the card: first name, initial, member number.
//   private  signs the time into each QR. It never leaves the member's phone, so a QR can't be made from a scanned one.
//   own      unlocks the member's own view (full name).
// cards.json only holds scrambled entries, listed under ids that can't be turned back into a code or a name.
const enc = new TextEncoder();
const sha = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
export const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const SECRET = /^[0-9a-f]{32}$/;
export const codeOf = async (secret) => b64((await sha(`code|${secret}`)).slice(0, 16));
export const idOf = async (code) => b64((await sha(`id|${code}`)).slice(0, 16));
export const privateOf = (secret) => sha(`key|${secret}`);
export const ownKey = (secret) => sha(`own|${secret}`);
export const viewKey = (code) => sha(`view|${code}`);

const aes = (raw, use) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, [use]);
// The number used once comes from the key and the text, so unchanged cards give an unchanged file.
export async function lock(raw, data) {
  const text = JSON.stringify(data);
  const iv = (await sha(`iv|${b64(raw)}|${text}`)).slice(0, 12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(raw, "encrypt"), enc.encode(text)));
  return b64(new Uint8Array([...iv, ...ct]));
}
export async function unlock(raw, s) {
  const u = unb64(s);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, await aes(raw, "decrypt"), u.slice(12))));
}

const CURVE = { name: "ECDSA", namedCurve: "P-256" }, SIGN = { name: "ECDSA", hash: "SHA-256" };
const message = (code, t) => enc.encode(`tnhw-card|${code}|${t}`);

export const signer = async (secret, { x, y }) =>
  crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x, y, d: b64(await privateOf(secret)) }, CURVE, false, ["sign"]);

export async function makeQr(key, code, now = Date.now()) {
  const t = Math.floor(now / 1000).toString(36);
  return `${code}.${t}.${b64(new Uint8Array(await crypto.subtle.sign(SIGN, key, message(code, t))))}`;
}

// A card photo is refused after about a minute and a half. The minute ahead allows for phones with a fast clock.
const MAX_AGE = 90, MAX_AHEAD = 60;

// list = the contents of cards.json, or null when it couldn't be fetched.
export async function checkQr(text, list, now = Date.now()) {
  const m = /^([\w-]{22})\.([0-9a-z]{6,8})\.([\w-]{86})$/.exec(text);
  if (!m) return { result: "invalid" };
  if (!usable(list, now)) return { result: "error" };
  const entry = list.cards[await idOf(m[1])];
  if (!entry) return { result: "invalid" };
  const card = await unlock(await viewKey(m[1]), entry.v);
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: card.x, y: card.y }, CURVE, false, ["verify"]);
  if (!await crypto.subtle.verify(SIGN, key, unb64(m[3]), message(m[1], m[2])) || past(card.until, now)) return { result: "invalid" };
  const age = now / 1000 - parseInt(m[2], 36);
  return age > MAX_AGE || age < -MAX_AHEAD ? { result: "again" } : { result: "valid", card };
}

export const past = (day, now = Date.now()) => now > Date.parse(`${day}T23:59:59+02:00`);
// If the list stops being refreshed, cards stop checking instead of stopped cards passing for ever.
export const usable = (list, now = Date.now()) => !!list?.cards && !past(list.goodUntil, now);

export async function fetchList() {
  try {
    const r = await fetch(`cards.json?${Date.now()}`, { cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
