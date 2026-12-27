import { readFileSync } from "node:fs";
import { parseQrToken, qrTokenOk, parseAddToken, addTokenOk, totpKey, totpOk } from "./codes.js";
import { isEligible } from "./crm.js";
import * as pages from "./pages.js";

const ASSETS = Object.fromEntries(["banner.png", "google-logo.png", "google-wide-logo.png"].map(
  (n) => [n, readFileSync(new URL(`../assets/${n}`, import.meta.url))]));

const HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

// Per-address limit for one instance. The signed codes stop guessing; this only protects the CRM from floods.
function limiter(max, windowMs) {
  let hits = new Map(), start = Date.now();
  return (key) => {
    if (Date.now() - start > windowMs) { hits = new Map(); start = Date.now(); }
    const n = (hits.get(key) || 0) + 1;
    hits.set(key, n);
    return n <= max;
  };
}

export function createApp({ cfg, crm, makeApplePass, googleSaveUrl, log = (o) => console.log(JSON.stringify(o)) }) {
  const allow = limiter(60, 60_000);

  async function check(token, otp, send) {
    const now = new Date();
    const qr = parseQrToken(token);
    if (!qr) { log({ event: "scan", result: "unknown code" }); return send(200, pages.invalidPage()); }
    const member = await crm.byNumber(qr.number);
    const info = { event: "scan", platform: qr.platform, member: member?.Member_Number };
    if (!member?.Member_Card_Code || !qrTokenOk(cfg.secret, qr, member.Member_Card_Code) || !isEligible(member) || now > cfg.validUntilEnd) { log({ ...info, result: "not valid" }); return send(200, pages.invalidPage()); }
    if (qr.platform === "g" && !totpOk(totpKey(cfg.secret, member.Member_Card_Code), otp || "")) { log({ ...info, result: "old code" }); return send(200, pages.scanAgainPage()); }
    log({ ...info, result: "valid" });
    return send(200, pages.validPage(member, now));
  }

  async function add(token, action, send) {
    const parsed = parseAddToken(token);
    const member = parsed && await crm.byId(parsed.id);
    if (!member?.Member_Card_Code || !addTokenOk(cfg.secret, parsed, member.Member_Card_Code) || !isEligible(member)) return send(404, pages.linkDeadPage());
    if (!action) return send(200, pages.addPage(member, `/add/${token}`, { apple: !!makeApplePass, google: !!googleSaveUrl }));
    if (action === "apple.pkpass" && makeApplePass) {
      const pass = await makeApplePass(member);
      log({ event: "add", platform: "a", member: member.Member_Number });
      return send(200, pass, { "Content-Type": "application/vnd.apple.pkpass", "Content-Disposition": 'attachment; filename="tnhw-member-card.pkpass"' });
    }
    if (action === "google" && googleSaveUrl) {
      const url = await googleSaveUrl(member);
      log({ event: "add", platform: "g", member: member.Member_Number });
      return send(302, "", { Location: url });
    }
    return send(404, pages.linkDeadPage());
  }

  return async function handler(req, res) {
    const send = (status, body, extra = {}) => {
      res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", ...HEADERS, ...extra });
      res.end(req.method === "HEAD" ? undefined : body);
    };
    try {
      if (req.method !== "GET" && req.method !== "HEAD") return send(405, "");
      const path = req.url.split("?")[0];
      const [, root, a, b, ...rest] = path.split("/");
      if (root === "health") return send(200, "ok");
      if (root === "assets" && Object.hasOwn(ASSETS, a ?? "")) return send(200, ASSETS[a], { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" });
      // Cloud Run puts the real caller last in this header; earlier entries can be faked.
      const caller = req.headers["x-forwarded-for"]?.split(",").at(-1).trim() || req.socket.remoteAddress;
      if (!allow(caller)) return send(429, pages.errorPage(), { "Retry-After": "60" });
      if (root === "c" && a && !rest.length) return await check(a, b, send);
      if (root === "add" && a && !rest.length) return await add(a, b, send);
      return send(404, pages.linkDeadPage());
    } catch (e) {
      log({ severity: "ERROR", event: "error", message: e.message });
      if (!res.headersSent) send(503, pages.errorPage());
    }
  };
}
