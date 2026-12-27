import { test } from "node:test";
import assert from "node:assert/strict";
import { buildList } from "../scripts/publish-cards.js";
import { codeOf, idOf, viewKey, ownKey, unlock, signer, makeQr, checkQr } from "../../card/lib.js";

const secret = "0123456789abcdef0123456789abcdef";
const sam = { First_Name: "Sam", Last_Name: "Sample", Member_Number: "1001", Member_Card_Code: secret, Member_Card_Status: "Issued", Membership_Standing: "Active", Constitution_2026_Adopted: true };
const list = (m = sam, good = "2099-01-01", until = "2099-01-01") => buildList([m], good, until);
const code = await codeOf(secret);
async function key() {
  const l = await list();
  return signer(secret, await unlock(await viewKey(code), l.cards[await idOf(code)].v));
}

test("a live card checks as valid and shows first name and initial only", async () => {
  const r = await checkQr(await makeQr(await key(), code), await list());
  assert.equal(r.result, "valid");
  assert.equal(r.card.n, "Sam S.");
});

test("the published list and the QR give nothing away", async () => {
  const l = await list(), text = JSON.stringify(l), qr = await makeQr(await key(), code);
  assert.doesNotMatch(text, new RegExp(`Sam|Sample|1001|${secret}|${code}`));
  assert.ok(!qr.includes(secret));
  await assert.rejects(unlock(await viewKey(code), l.cards[await idOf(code)].o)); // a store can't open the full name
  assert.equal((await unlock(await ownKey(secret), l.cards[await idOf(code)].o)).n, "Sam Sample");
  assert.deepEqual(l, await list()); // unchanged members give an unchanged file
});

test("a screenshot, a wrong clock and a changed time are refused", async () => {
  const k = await key(), l = await list(), now = Date.now();
  assert.equal((await checkQr(await makeQr(k, code, now - 80_000), l, now)).result, "valid");
  assert.equal((await checkQr(await makeQr(k, code, now - 95_000), l, now)).result, "again");
  assert.equal((await checkQr(await makeQr(k, code, now + 120_000), l, now)).result, "again");
  const old = (await makeQr(k, code, now - 600_000)).split(".");
  old[1] = Math.floor(now / 1000).toString(36);
  assert.equal((await checkQr(old.join("."), l, now)).result, "invalid");
});

test("stopped, replaced, no longer qualifying, expired and made-up cards are not valid", async () => {
  const qr = await makeQr(await key(), code);
  for (const x of [{ Member_Card_Status: "Stopped" }, { Membership_Standing: "Pending" }, { Constitution_2026_Adopted: false }, { Member_Card_Code: "f".repeat(32) }, { Member_Card_Code: null }])
    assert.equal((await checkQr(qr, await list({ ...sam, ...x }))).result, "invalid");
  assert.equal((await checkQr(qr, await list(sam, "2099-01-01", "2020-01-01"))).result, "invalid");
  for (const bad of ["", "x", `${"A".repeat(22)}.${"a".repeat(6)}.${"A".repeat(86)}`]) assert.equal((await checkQr(bad, await list())).result, "invalid");
});

test("no list, or a list nobody refreshed, says can't check", async () => {
  const qr = await makeQr(await key(), code);
  assert.equal((await checkQr(qr, null)).result, "error");
  assert.equal((await checkQr(qr, await list(sam, "2020-01-01"))).result, "error");
});
