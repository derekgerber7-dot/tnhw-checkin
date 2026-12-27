import qrcode from "./qrcode.js";
import { SECRET, codeOf, idOf, viewKey, ownKey, unlock, signer, makeQr, fetchList, usable, past } from "./lib.js";

const $ = (id) => document.getElementById(id);
const NEW_CODE = 20, RECHECK = 60; // seconds
let store = null;
try { store = localStorage; } catch { /* private browsing */ }

let secret = "", code, key = null, qrAt = 0, listAt = 0, busy = false;

function say(title, text) {
  $("title").textContent = title; $("text").textContent = text;
  $("msg").hidden = false; $("card").hidden = true; $("help").hidden = true;
}

async function load() {
  const list = await fetchList();
  listAt = Date.now();
  if (!usable(list)) {
    if (!key) say("Can't open your card right now", "Check that your phone is online. This page tries again by itself.");
    return;
  }
  const entry = list.cards[await idOf(code)];
  const view = entry && await unlock(await viewKey(code), entry.v);
  if (!view || past(view.until)) {
    key = null;
    say("Card not valid", "This card has been stopped, replaced or has expired. Please email finance@taranhw.co.za if you think that's wrong.");
    return;
  }
  const own = await unlock(await ownKey(secret), entry.o);
  key = await signer(secret, view);
  store?.setItem("tnhw-card", secret);
  $("name").textContent = own.n; $("no").textContent = view.no;
  $("until").textContent = new Date(`${view.until}T12:00:00+02:00`).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
  $("msg").hidden = true; $("card").hidden = false;
  $("help").hidden = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
}

async function draw() {
  const url = new URL("check.html", location.href);
  url.hash = await makeQr(key, code);
  const q = qrcode(0, "L");
  q.addData(url.href);
  q.make();
  const n = q.getModuleCount(), s = 6, pad = 4, c = $("qr"), g = c.getContext("2d");
  c.width = c.height = (n + pad * 2) * s;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#000";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + pad) * s, (y + pad) * s, s, s);
  qrAt = Date.now();
}

async function tick() {
  if (busy || document.hidden || !secret) return;
  busy = true;
  try {
    if (Date.now() - listAt > (key ? RECHECK : 5) * 1000) await load();
    if (key) {
      if (Date.now() - qrAt >= NEW_CODE * 1000) await draw();
      $("tick").textContent = `New code in ${Math.max(0, Math.ceil(NEW_CODE - (Date.now() - qrAt) / 1000))} s`;
    }
  } catch { if (!key) say("Can't open your card", "Please update your phone's browser, or email finance@taranhw.co.za."); }
  finally { busy = false; }
}

async function start() {
  const fromLink = location.hash.slice(1), saved = store?.getItem("tnhw-card") || "";
  secret = SECRET.test(fromLink) ? fromLink : SECRET.test(saved) ? saved : "";
  key = null; qrAt = listAt = 0;
  if (!secret) return say("Open your personal link", "Use the link that Tara Neighbourhood Watch sent you to open your card.");
  // Keeps the personal link in the address, so an icon added to the home screen opens this card.
  if (!fromLink) history.replaceState(null, "", `#${secret}`);
  code = await codeOf(secret);
  await tick();
}
addEventListener("hashchange", start);
document.addEventListener("visibilitychange", () => { listAt = 0; tick(); });
setInterval(tick, 500);
start();
