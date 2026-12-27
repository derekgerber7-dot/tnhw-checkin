import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPairSync } from "node:crypto";
import { qrToken, addToken, totp, totpKey, TOTP_PERIOD } from "../lib/codes.js";
import { createApp } from "../lib/app.js";
import { createCrm } from "../lib/crm.js";
import { makeApplePass } from "../lib/apple.js";
import { createGoogle } from "../lib/google.js";

const dir = mkdtempSync(join(tmpdir(), "card-"));
const ssl = (...a) => execFileSync("openssl", a, { cwd: dir, stdio: ["ignore", "pipe", "ignore"] });
const secret = "s".repeat(40), code = "0123456789abcdef0123456789abcdef", id = "7313407000000000001";
let cfg, base, member, googleCalls, crmDown = false;
const logs = [];
const get = (p) => fetch(base + p, { redirect: "manual" });
const step = () => Math.floor(Date.now() / 1000 / TOTP_PERIOD);
const otp = (d = 0) => totp(totpKey(secret, code), step() + d);

before(async () => {
  for (const n of ["ca", "leaf"]) ssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", `${n}.key`, "-out", `${n}.pem`, "-days", "2", "-subj", `/CN=${n}`);
  const pem = (n) => readFileSync(join(dir, n), "utf8");
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  cfg = {
    baseUrl: "https://card.example", secret, validUntilEnd: new Date("2099-02-28T23:59:59+02:00"),
    apple: { passTypeIdentifier: "pass.example.card", teamIdentifier: "TEAM123456", wwdr: pem("ca.pem"), signerCert: pem("leaf.pem"), signerKey: pem("leaf.key") },
    google: { issuerId: "338800", serviceAccount: { client_email: "x@y.z", private_key_id: "k", private_key: privateKey } },
  };
  googleCalls = [];
  const googleFetch = async (url, o) => {
    if (url.includes("oauth2")) return Response.json({ access_token: "t" });
    googleCalls.push([o.method, url, JSON.parse(o.body)]);
    return new Response("{}", { status: o.method === "POST" && url.endsWith("genericClass") ? 409 : 200 });
  };
  const find = (ok) => { if (crmDown) throw new Error("down"); return ok ? member : null; };
  const app = createApp({
    cfg, log: (o) => logs.push(o),
    crm: { byNumber: async (n) => find(n === member.Member_Number), byId: async (i) => find(i === id) },
    makeApplePass: (m) => makeApplePass(cfg, m), googleSaveUrl: createGoogle(cfg, googleFetch),
  });
  const srv = createServer(app).listen(0);
  srv.unref();
  base = `http://127.0.0.1:${srv.address().port}`;
});
const fresh = (x = {}) => { member = { id, First_Name: "Sam", Last_Name: "O'Sample<b>", Member_Number: "1001", Member_Card_Code: code, Member_Card_Status: "Issued", Membership_Standing: "Active", Constitution_2026_Adopted: true, ...x }; };
const link = (exp = Math.floor(Date.now() / 1000) + 999) => `/add/${addToken(secret, id, exp, code)}`;

test("TOTP matches the RFC 6238 test values", () => {
  const key = Buffer.from("12345678901234567890");
  assert.equal(totp(key, 1), "94287082");
  assert.equal(totp(key, Math.floor(1111111109 / 30)), "07081804");
});

test("a valid iPhone card shows first name and initial only", async () => {
  fresh();
  const r = await get(`/c/${qrToken(secret, "a", "1001", code)}`), t = await r.text();
  assert.match(t, /<h1>Valid member/);
  assert.match(t, /Sam O\./);
  assert.doesNotMatch(t, /Sample/);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("the card stops the moment the CRM says so", async () => {
  for (const x of [{ Membership_Standing: "Pending" }, { Constitution_2026_Adopted: false }, { Member_Card_Status: "Stopped" }, { Member_Card_Code: "f".repeat(32) }]) {
    fresh(x);
    const t = await (await get(`/c/${qrToken(secret, "a", "1001", code)}`)).text();
    assert.match(t, /Card not valid/);
    assert.doesNotMatch(t, /Sam|1001/);
  }
});

test("made-up, altered and old codes are refused", async () => {
  fresh();
  const g = qrToken(secret, "g", "1001", code);
  for (const c of [`a.1001.${"A".repeat(22)}`, qrToken("x".repeat(40), "a", "1001", code), g.replace(/^g/, "a"), "a", "%27%20or%201=1"])
    assert.match(await (await get(`/c/${c}`)).text(), /Card not valid/);
  for (const p of ["", "/12345678", `/${otp(-10)}`]) assert.match(await (await get(`/c/${g}${p}`)).text(), /Scan the card again/);
  assert.match(await (await get(`/c/${g}/${otp()}`)).text(), /<h1>Valid member/);
});

test("if the CRM can't be reached it says so instead of calling the card bad", async () => {
  fresh(); crmDown = true;
  const r = await get(`/c/${qrToken(secret, "a", "1001", code)}`);
  crmDown = false;
  assert.equal(r.status, 503);
  assert.match(await r.text(), /can't check right now/);
});

test("add links: work, expire, die on reissue, and can't be made from a scanned code", async () => {
  fresh();
  assert.match(await (await get(link())).text(), /Add to Apple Wallet|add to Apple Wallet/);
  assert.equal((await get(link(1700000000))).status, 404);
  assert.equal((await get(`/add/${qrToken(secret, "a", "1001", code)}`)).status, 404);
  fresh({ Member_Card_Code: "f".repeat(32) });
  assert.equal((await get(link())).status, 404);
  fresh({ Membership_Standing: "Pending" });
  assert.equal((await get(`${link()}/apple.pkpass`)).status, 404);
});

test("the Apple pass is complete and its signature checks out", async () => {
  fresh();
  const r = await get(`${link()}/apple.pkpass`);
  assert.equal(r.headers.get("content-type"), "application/vnd.apple.pkpass");
  writeFileSync(join(dir, "p.pkpass"), Buffer.from(await r.arrayBuffer()));
  execFileSync("unzip", ["-oq", "p.pkpass", "-d", "pass"], { cwd: dir });
  const pass = JSON.parse(readFileSync(join(dir, "pass/pass.json")));
  assert.equal(pass.serialNumber, "1001");
  assert.equal(pass.barcodes[0].message, `https://card.example/c/${qrToken(secret, "a", "1001", code)}`);
  assert.equal(pass.generic.primaryFields[0].value, "Sam O'Sample<b>");
  ssl("smime", "-verify", "-in", "pass/signature", "-inform", "DER", "-content", "pass/manifest.json", "-noverify");
});

test("the Google link never carries the changing code's key", async () => {
  fresh();
  const r = await get(`${link()}/google`);
  assert.equal(r.status, 302);
  const jwt = r.headers.get("location").split("/save/")[1];
  const claims = Buffer.from(jwt.split(".")[1], "base64url").toString();
  const key = totpKey(secret, code).toString("hex");
  assert.doesNotMatch(claims, new RegExp(key));
  assert.deepEqual(googleCalls.map((c) => c[0]), ["POST", "PUT", "POST"]);
  const obj = googleCalls.at(-1)[2];
  assert.equal(obj.rotatingBarcode.totpDetails.parameters[0].key, key);
  const url = obj.rotatingBarcode.valuePattern.replace("{totp_value_0}", otp()).replace("https://card.example", "");
  assert.match(await (await get(url)).text(), /<h1>Valid member/);
});

test("logs hold no names or codes", () => assert.doesNotMatch(JSON.stringify(logs), new RegExp(`Sam|${code}`)));

test("CRM: simultaneous checks share one sign-in, and an expired one is renewed once", async () => {
  let signIns = 0, queries = 0;
  const crm = createCrm({}, async (url) => {
    if (url.includes("oauth")) { signIns++; return Response.json({ access_token: "t" + signIns }); }
    return ++queries === 3 ? new Response("", { status: 401 }) : Response.json({ data: [{ id }] });
  });
  await Promise.all([crm.byNumber("1001"), crm.byNumber("1001")]);
  assert.equal(signIns, 1);
  assert.equal((await crm.byId(id)).id, id);
  assert.equal(signIns, 2);
  assert.throws(() => crm.byNumber("' or 1=1"));
});
