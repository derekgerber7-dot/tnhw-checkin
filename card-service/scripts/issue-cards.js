// Gives every qualifying member a number and a card code in the CRM, and writes their personal links to a CSV.
//   node scripts/issue-cards.js                      lists what would happen, changes nothing
//   node scripts/issue-cards.js --apply links.csv --until 2028-02-28    makes the changes
//   ... --only <CRM contact id>                      does it for one member
// Settings: ZOHO_TNHW_CLIENT_ID, ZOHO_TNHW_CLIENT_SECRET, ZOHO_TNHW_REFRESH_TOKEN. For wallet links too: CARD_SECRET, BASE_URL.
// The CRM adds new cards to the published list within 2 hours (function refresh_member_cards),
// and shows each member their link in the portal, under My Membership Card.
// Members who already have a card keep it. Stopped cards stay stopped. Sends no email.
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addToken } from "../lib/codes.js";
import { buildEntry } from "../lib/home-card.js";

const env = process.env;
const { values: { apply: out, only, until } } = parseArgs({ options: { apply: { type: "string" }, only: { type: "string" }, until: { type: "string" } } });
if (out !== undefined && !out.endsWith(".csv")) throw new Error("Give a .csv file name for the links");
if (out !== undefined && !/^\d{4}-\d\d-\d\d$/.test(until ?? "")) throw new Error("Give --until YYYY-MM-DD, the last day the cards work");
if (only !== undefined && !/^\d{10,25}$/.test(only)) throw new Error("--only needs a CRM contact id");
const HOME_CARD = "https://derekgerber7-dot.github.io/tnhw-checkin/card/";
const LINK_DAYS = 60, FIRST_NUMBER = 1001;

const { access_token } = await (await fetch("https://accounts.zoho.com/oauth/v2/token", {
  method: "POST",
  body: new URLSearchParams({ grant_type: "refresh_token", client_id: env.ZOHO_TNHW_CLIENT_ID, client_secret: env.ZOHO_TNHW_CLIENT_SECRET, refresh_token: env.ZOHO_TNHW_REFRESH_TOKEN }),
})).json();
if (!access_token) throw new Error("Zoho sign-in failed");

async function crm(path, method, body) {
  const r = await fetch(`https://www.zohoapis.com/crm/v8/${path}`, { method, headers: { Authorization: `Zoho-oauthtoken ${access_token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (r.status === 204) return { data: [] };
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}
async function select(where) {
  const all = [];
  for (let more = true; more;) {
    const j = await crm("coql", "POST", { select_query: `select id, First_Name, Last_Name, Email, Member_Number, Member_Card_Code, Member_Card_Status from Contacts where ${where} order by id asc limit ${all.length}, 200` });
    all.push(...j.data);
    more = !!j.info?.more_records;
  }
  return all;
}

const members = (await select("(Membership_Standing = 'Active' and Constitution_2026_Adopted = true)")).filter((m) => !only || m.id === only);
const numbered = await select("Member_Number is not null"); // includes people who left: numbers are never reused
let next = Math.max(FIRST_NUMBER - 1, ...numbered.map((m) => Number(m.Member_Number) || 0)) + 1;
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
const todo = [];
for (const m of members.filter((m) => m.Member_Card_Status !== "Stopped" && !m.Member_Card_Code)) {
  const card = { id: m.id, Member_Number: m.Member_Number || String(next++), Member_Card_Code: randomBytes(16).toString("hex"), Member_Card_Status: "Issued", Member_Card_Issued_On: today };
  if (out) {
    card.Member_Card_List_Entry = await buildEntry({ ...m, ...card }, until);
    card.Member_Card_Valid_Until = until; // for the member portal; the date that counts is inside the entry
  }
  todo.push(card);
}
console.log(`${members.length} qualify, ${members.filter((m) => !m.Email).length} without email, ${todo.length} need a new card`);

if (out) {
  const issued = new Map();
  for (let i = 0; i < todo.length; i += 100) {
    const batch = todo.slice(i, i + 100);
    const j = await crm("Contacts", "PUT", { data: batch, trigger: [] });
    j.data.forEach((r, k) => (r.code === "SUCCESS" ? issued.set(batch[k].id, batch[k]) : console.error("Not saved:", batch[k].id, r.message)));
  }
  const expires = Math.floor(Date.now() / 1000) + LINK_DAYS * 86400;
  const walletLink = (m) => (env.CARD_SECRET && env.BASE_URL ? `${env.BASE_URL.replace(/\/+$/, "")}/add/${addToken(env.CARD_SECRET, m.id, expires, m.Member_Card_Code)}` : "");
  // A leading = + - or @ would run as a formula in Excel.
  const cell = (v) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
  const rows = members.map((m) => ({ ...m, ...issued.get(m.id) })).filter((m) => m.Member_Card_Status === "Issued" && m.Member_Card_Code);
  writeFileSync(out, ["id,first_name,last_name,email,member_number,card_link,wallet_link", ...rows.map((m) =>
    [m.id, m.First_Name, m.Last_Name, m.Email, m.Member_Number, `${HOME_CARD}#${m.Member_Card_Code}`, walletLink(m)].map(cell).join(","))].join("\n"), { mode: 0o600 });
  console.log(`${issued.size} cards issued, ${rows.length} links written to ${out}`);
}
