import { createECDH } from "node:crypto";
import { b64, codeOf, idOf, privateOf, ownKey, viewKey, lock } from "../../card/lib.js";

// One line of card/cards.json: "<id>":{"v":"...","o":"..."}. It is saved with the member in the CRM (Member Card List Entry),
// and the CRM function publish_member_cards joins the lines of all live cards into the published list.
export async function buildEntry(m, until) {
  const code = await codeOf(m.Member_Card_Code);
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(await privateOf(m.Member_Card_Code));
  const pub = ecdh.getPublicKey();
  const entry = {
    v: await lock(await viewKey(code), { n: `${m.First_Name} ${[...m.Last_Name][0]}.`, no: m.Member_Number, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)), until }),
    o: await lock(await ownKey(m.Member_Card_Code), { n: `${m.First_Name} ${m.Last_Name}` }),
  };
  return `"${await idOf(code)}":${JSON.stringify(entry)}`;
}

export const buildList = (entries, goodUntil) => JSON.parse(`{"goodUntil":"${goodUntil}","cards":{${entries.join(",")}}}`);
