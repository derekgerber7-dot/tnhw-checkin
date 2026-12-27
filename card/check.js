import { checkQr, fetchList } from "./lib.js";

const $ = (id) => document.getElementById(id);
const MARK = { valid: "M5 13l4.5 4.5L19 7", invalid: "M6 6l12 12M18 6L6 18" };

function show(result, title, text, foot = "", who = "") {
  $("box").className = `card result ${result}`;
  $("mark").setAttribute("d", MARK[result] || "M12 6v7l4 2");
  $("title").textContent = title; $("text").textContent = text; $("foot").textContent = foot;
  $("who").textContent = who; $("who").hidden = !who;
}

async function run() {
  show("", "Checking the card", "");
  let r;
  try { r = await checkQr(location.hash.slice(1), await fetchList()); } catch { r = { result: "invalid" }; }
  if (r.result === "valid") {
    const at = new Date().toLocaleString("en-ZA", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
    show("valid", "Valid member", `Member no. ${r.card.no}. Checked ${at}`, "The name should match the person. For member discounts only. It isn't an ID or a patrol permit.", r.card.n);
  } else if (r.result === "again") {
    show("again", "Scan the card again", "The code changes all the time, and this one is too old. Ask the member to open the card on their phone, then scan it. Don't accept a screenshot.");
  } else if (r.result === "error") {
    show("error", "We can't check right now", "This doesn't mean the card is bad. Check your internet connection and scan again in a minute.");
  } else {
    show("invalid", "Card not valid", "Please don't give the member discount on this card.", "The member can email finance@taranhw.co.za.");
  }
}
addEventListener("hashchange", run);
run();
