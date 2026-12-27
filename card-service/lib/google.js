import { createHash, createSign } from "node:crypto";
import { qrToken, totpKey, TOTP_DIGITS, TOTP_PERIOD } from "./codes.js";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const text = (value) => ({ defaultValue: { language: "en", value } });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

export function signJwt(account, claims) {
  const body = `${b64({ alg: "RS256", typ: "JWT", kid: account.private_key_id })}.${b64(claims)}`;
  return `${body}.${createSign("RSA-SHA256").update(body).sign(account.private_key, "base64url")}`;
}

const classId = (cfg) => `${cfg.google.issuerId}.tnhw_member_card`;

export function buildObject(cfg, member) {
  const image = (file) => ({ sourceUri: { uri: `${cfg.baseUrl}/assets/${file}` }, contentDescription: text("Tara Neighbourhood Watch") });
  return {
    // The card code is part of the id, so a reissued card is a new card and the old one can't be refreshed into it.
    id: `${cfg.google.issuerId}.${member.Member_Number}_${createHash("sha256").update(member.Member_Card_Code).digest("hex").slice(0, 8)}`,
    classId: classId(cfg),
    state: "ACTIVE",
    cardTitle: text("Tara Neighbourhood Watch"),
    subheader: text("Member"),
    header: text(`${member.First_Name} ${member.Last_Name}`),
    logo: image("google-logo.png"),
    wideLogo: image("google-wide-logo.png"),
    hexBackgroundColor: "#ffffff",
    textModulesData: [
      { id: "number", header: "Member no.", body: member.Member_Number },
      { id: "until", header: "Valid until", body: cfg.validUntilEnd.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Johannesburg" }) },
      { id: "about", header: "About this card", body: "Show this card at businesses that offer members a discount. It isn't an ID or a patrol permit. Questions, or lost your phone? finance@taranhw.co.za" },
    ],
    validTimeInterval: { end: { date: cfg.validUntilEnd.toISOString() } },
    rotatingBarcode: {
      type: "QR_CODE",
      valuePattern: `${cfg.baseUrl}/c/${qrToken(cfg.secret, "g", member.Member_Number, member.Member_Card_Code)}/{totp_value_0}`,
      alternateText: "Scan to check this card",
      totpDetails: {
        algorithm: "TOTP_SHA1",
        periodMillis: String(TOTP_PERIOD * 1000),
        parameters: [{ key: totpKey(cfg.secret, member.Member_Card_Code).toString("hex"), valueLength: TOTP_DIGITS }],
      },
    },
  };
}

export function createGoogle(cfg, fetchFn = fetch) {
  const account = cfg.google.serviceAccount;
  let token = null, expires = 0, classReady = false;

  async function accessToken() {
    if (token && Date.now() < expires) return token;
    const now = Math.floor(Date.now() / 1000);
    const r = await fetchFn("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: signJwt(account, { iss: account.client_email, scope: "https://www.googleapis.com/auth/wallet_object.issuer", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }),
      }),
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json();
    if (!j.access_token) throw new Error(`Google sign-in failed: ${j.error || r.status}`);
    token = j.access_token;
    expires = Date.now() + 50 * 60 * 1000;
    return token;
  }
  async function call(method, path, body) {
    const r = await fetchFn(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    return r.status;
  }
  // Creates the item, or updates it when it is already there.
  async function put(kind, body) {
    let status = await call("POST", `/${kind}`, body);
    if (status === 409) status = await call("PUT", `/${kind}/${encodeURIComponent(body.id)}`, body);
    if (status !== 200) throw new Error(`Google Wallet ${kind} failed: ${status}`);
  }

  // The card is stored with Google first and the link only names it, so the link never carries the code's secret key.
  return async function saveUrl(member) {
    if (!classReady) {
      await put("genericClass", { id: classId(cfg), multipleDevicesAndHoldersAllowedStatus: "ONE_USER_ALL_DEVICES" });
      classReady = true;
    }
    const object = buildObject(cfg, member);
    await put("genericObject", object);
    const jwt = signJwt(account, {
      iss: account.client_email, aud: "google", typ: "savetowallet", iat: Math.floor(Date.now() / 1000),
      payload: { genericObjects: [{ id: object.id, classId: object.classId }] },
    });
    return `https://pay.google.com/gp/v/save/${jwt}`;
  };
}
