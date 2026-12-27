// Writes card/cards.json, the scrambled list that the home screen cards are checked against.
// Only members who qualify and whose card is Issued are on it, so anyone else's card stops when this runs and is pushed.
//   node scripts/publish-cards.js <good for how many days> <valid until YYYY-MM-DD>
// Settings: ZOHO_TNHW_CLIENT_ID, ZOHO_TNHW_CLIENT_SECRET, ZOHO_TNHW_REFRESH_TOKEN.
import { createECDH } from "node:crypto";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { SECRET, b64, codeOf, idOf, privateOf, ownKey, viewKey, lock } from "../../card/lib.js";
import { isEligible } from "../lib/crm.js";

export async function buildList(members, goodUntil, until) {
  const cards = [];
  for (const m of members.filter((m) => isEligible(m) && SECRET.test(m.Member_Card_Code ?? ""))) {
    const code = await codeOf(m.Member_Card_Code);
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(await privateOf(m.Member_Card_Code));
    const pub = ecdh.getPublicKey();
    cards.push([await idOf(code), {
      v: await lock(await viewKey(code), { n: `${m.First_Name} ${[...m.Last_Name][0]}.`, no: m.Member_Number, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)), until }),
      o: await lock(await ownKey(m.Member_Card_Code), { n: `${m.First_Name} ${m.Last_Name}` }),
    }]);
  }
  return { goodUntil, cards: Object.fromEntries(cards.sort((a, b) => (a[0] < b[0] ? -1 : 1))) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { createCrm } = await import("../lib/crm.js");
  const env = process.env, days = Number(process.argv[2]), until = process.argv[3];
  if (!(days > 0) || !/^\d{4}-\d\d-\d\d$/.test(until ?? "")) throw new Error("Usage: publish-cards.js <days> <YYYY-MM-DD>");
  const crm = createCrm({ clientId: env.ZOHO_TNHW_CLIENT_ID, clientSecret: env.ZOHO_TNHW_CLIENT_SECRET, refreshToken: env.ZOHO_TNHW_REFRESH_TOKEN });
  const members = await crm.issued();
  const goodUntil = new Date(Date.now() + days * 86400000).toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
  const list = await buildList(members, goodUntil, until);
  writeFileSync(new URL("../../card/cards.json", import.meta.url), JSON.stringify(list, null, 1) + "\n");
  console.log(`${Object.keys(list.cards).length} cards on the list, good until ${goodUntil}`);
}
