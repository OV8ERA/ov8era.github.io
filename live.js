// Live box on the front page: stream, who is on the air, and the repeater's received signal.
// The data comes from MainFrame, which allows this site to read it (Access-Control-Allow-Origin
// in web/install_web.sh, repo svxLink_Reflector).
"use strict";
const LIVE = "https://ov8era.duckdns.org";
const $ = id => document.getElementById(id);

async function getJson(path) {
  const r = await fetch(LIVE + path, {cache: "no-store", signal: AbortSignal.timeout(8000)});
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

// Who is on the air (reflector status, every 2 s)
let net = null, netOk = 0, offset = 0;
function clock(s) {
  s = Math.max(0, Math.floor(s));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function when(t) {
  const d = new Date(t * 1000), time = d.toLocaleTimeString("da-DK", {hour: "2-digit", minute: "2-digit"});
  if (d.toDateString() === new Date().toDateString()) return "kl. " + time;
  return d.toLocaleDateString("da-DK", {day: "numeric", month: "long"}) + " kl. " + time;
}
function renderAir() {
  const box = $("air"), call = $("air-call"), info = $("air-info");
  const fresh = net && Date.now() - netOk < 15000;
  const t = fresh && net.online ? net.talkers[0] : null;
  box.classList.toggle("on", !!t);
  if (t) {
    call.textContent = t.call;
    info.textContent = "taler nu" + (t.start ? " · " + clock(Date.now() / 1000 + offset - t.start) : "");
  } else if (!fresh) {
    call.textContent = netTried ? "Ingen forbindelse til livedata" : "Henter livedata …";
    info.textContent = "";
  } else if (!net.online) {
    call.textContent = "Netværket er nede";
    info.textContent = "";
  } else {
    call.textContent = "Ingen taler lige nu";
    const h = net.heard[0];
    info.textContent = h ? "Senest: " + h.call + ", " + when(h.start) : "";
  }
}
let netTried = false;
async function pollNet() {
  try {
    net = await getJson("/api/status");
    netOk = Date.now();
    offset = net.now - netOk / 1000;
  } catch (e) { /* renderAir() shows it once the data is old */ }
  netTried = true;
  renderAir();
  setTimeout(pollNet, document.hidden ? 15000 : 2000);
}

// Received signal at the repeater (watchdog telemetry, every second)
let rpt = null, rptOk = 0;
function renderSignal() {
  const p = rpt && rpt.latest;
  const live = p && Date.now() - rptOk < 10000 && rpt.age < 10 && Number.isFinite(p.rssi);
  $("signal").classList.toggle("stale", !live);
  $("rssi").textContent = live ? p.rssi.toFixed(0) + " dBm" : "ingen data";
  $("rssi-bar").style.width = live ? (Math.min(1, Math.max(0, (p.rssi + 136) / 76)) * 100).toFixed(1) + "%" : "0";
  $("rssi-bar").classList.toggle("open", !!(live && p.squelch));
  if (live) $("meter").setAttribute("aria-valuenow", p.rssi.toFixed(0));
  else $("meter").removeAttribute("aria-valuenow");
}
async function pollSignal() {
  try {
    rpt = await getJson("/api/telemetry");
    rptOk = Date.now();
  } catch (e) { /* renderSignal() shows it once the data is old */ }
  renderSignal();
  setTimeout(pollSignal, document.hidden ? 15000 : 1000);
}

// Stream: a new connection on every start, so playback never continues from an old buffer
const player = $("player"), btn = $("listen");
let session = 0;
function setListening(on, note) {
  btn.classList.toggle("on", on);
  $("listen-text").textContent = on ? "Stop" : "Lyt med";
  $("listen-note").textContent = note || "Lyden er ca. 5 sekunder forsinket.";
}
btn.addEventListener("click", () => {
  const mine = ++session;                 // results of an older start are ignored
  if (btn.classList.contains("on")) {
    player.pause(); player.removeAttribute("src"); player.load();
    setListening(false);
    return;
  }
  player.src = LIVE + "/listen?t=" + Date.now();
  setListening(true, "Forbinder …");
  player.play()
    .then(() => { if (mine === session) setListening(true, "Du lytter, ca. 5 sekunder forsinket. Stille mellem overs."); })
    .catch(() => { if (mine === session) setListening(false, "Lyden kunne ikke startes. Prøv igen om lidt."); });
});
player.addEventListener("error", () => {
  if (btn.classList.contains("on") && player.getAttribute("src")) {
    session++;
    setListening(false, "Forbindelsen blev afbrudt. Tryk på Lyt med for at prøve igen.");
  }
});

setInterval(renderAir, 1000);
pollNet();
pollSignal();
