import { createHmac, timingSafeEqual } from "node:crypto";

const mac = (secret, ...parts) => createHmac("sha256", secret).update(parts.join("|")).digest("base64url").slice(0, 22);
const same = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// Code in the QR: <a|g>.<card code>.<signature>. The platform letter is signed, so a code copied from an
// Android card can't be passed off as an iPhone one to skip the changing part.
export const qrToken = (secret, platform, cardCode) => `${platform}.${cardCode}.${mac(secret, "qr", platform, cardCode)}`;

export function readQrToken(secret, token) {
  const m = /^([ag])\.([0-9a-f]{32})\.([\w-]{22})$/.exec(token);
  if (!m || !same(m[3], mac(secret, "qr", m[1], m[2]))) return null;
  return { platform: m[1], cardCode: m[2] };
}

// Personal "add to wallet" link. It is separate from the QR code, so someone who scans a card can't download it.
// The card code is part of the signature: a new code also kills the old link.
export const addToken = (secret, id, expires, cardCode) => `${id}.${expires}.${mac(secret, "add", id, expires, cardCode)}`;

export function parseAddToken(token) {
  const m = /^(\d{10,25})\.(\d{10})\.([\w-]{22})$/.exec(token);
  return m && { id: m[1], expires: Number(m[2]), sig: m[3] };
}
export const addTokenOk = (secret, parsed, cardCode, now = Date.now()) =>
  same(parsed.sig, mac(secret, "add", parsed.id, parsed.expires, cardCode)) && parsed.expires * 1000 > now;

// Changing number on Android cards (TOTP, RFC 6238, SHA-1). Google Wallet makes the same number on the phone.
export const TOTP_PERIOD = 30;
export const TOTP_DIGITS = 8;
export const totpKey = (secret, cardCode) => createHmac("sha256", secret).update(`totp|${cardCode}`).digest().subarray(0, 20);

export function totp(key, step, digits = TOTP_DIGITS) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", key).update(msg).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 10 ** digits).padStart(digits, "0");
}

// Accepts the last minute or so (time to scan and load) and one step ahead for phones with a fast clock.
export function totpOk(key, value, now = Date.now()) {
  const step = Math.floor(now / 1000 / TOTP_PERIOD);
  return /^\d{8}$/.test(value) && [1, 0, -1, -2].some((d) => same(value, totp(key, step + d)));
}
