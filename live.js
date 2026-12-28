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
// Stations on the reflector (without OZ3CC-W, the technical node behind the web stream) and web listeners
function renderOnline() {
  let text = "–";
  if (net && net.online && Date.now() - netOk < 15000) {
    const n = net.nodes.filter(x => x.call !== "OZ3CC-W").length;
    text = n + (n === 1 ? " station" : " stationer");
    if (net.listeners != null) text += " · " + net.listeners + (net.listeners === 1 ? " lytter" : " lyttere") + " på nettet";
  }
  $("online").textContent = "Forbundet lige nu: " + text;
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
  renderOnline();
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

// Stream. A plain <audio src> waits for about 32 KB before it plays: 8 s at this stream's 4 KB/s. Where the
// browser can (MediaSource with MP3), the page therefore fetches the stream and hands it over in small pieces.
// Other browsers (iPhone) use the plain player.
const player = $("player"), btn = $("listen");
const FAST = !!window.MediaSource && MediaSource.isTypeSupported("audio/mpeg");
const IDLE_NOTE = FAST ? "Lyden er et par sekunder forsinket." : "Lyden er op til ca. 10 sekunder forsinket.";
let session = 0, stopFast = null;
function setListening(on, note) {
  btn.classList.toggle("on", on);
  $("listen-text").textContent = on ? "Stop" : "Lyt med";
  $("listen-note").textContent = note || IDLE_NOTE;
}
function stopPlayer() {
  session++;                              // results of an older start are ignored
  if (stopFast) stopFast();
  stopFast = null;
  player.pause(); player.removeAttribute("src"); player.load();
  player.playbackRate = 1;
}
function started(mine) { if (mine === session) setListening(true, "Du lytter. Stille mellem overs."); }
function failed(mine, note) {
  if (mine !== session) return;
  stopPlayer();
  setListening(false, note);
}

function playPlain(mine) {
  player.src = LIVE + "/listen?t=" + Date.now();
  player.play().then(() => started(mine))
    .catch(() => failed(mine, "Lyden kunne ikke startes. Prøv igen om lidt."));
}

function playFast(mine) {
  const ms = new MediaSource(), url = URL.createObjectURL(ms), abort = new AbortController();
  let playing = false, target = 1.2;      // seconds of sound kept in hand; grows after a dropout
  const onWaiting = () => { if (playing) target = Math.min(4, target + 0.6); };
  player.addEventListener("waiting", onWaiting);
  stopFast = () => {
    abort.abort();
    player.removeEventListener("waiting", onWaiting);
    URL.revokeObjectURL(url);
  };
  player.src = url;
  player.play().then(() => { playing = true; started(mine); }).catch(() => {});  // feed() reports failures

  const event = (obj, name) => new Promise(done => obj.addEventListener(name, done, {once: true}));
  async function feed() {
    await event(ms, "sourceopen");
    const sb = ms.addSourceBuffer("audio/mpeg");
    const r = await fetch(LIVE + "/listen?t=" + Date.now(), {cache: "no-store", signal: abort.signal});
    if (!r.ok) throw new Error(r.status);
    const reader = r.body.getReader();
    for (;;) {
      const {done, value} = await reader.read();
      if (done) throw new Error("stream ended");
      if (mine !== session) return;
      let ready = event(sb, "updateend");
      sb.appendBuffer(value);
      await ready;
      if (mine !== session) return;
      if (player.currentTime > 60 && sb.buffered.length && sb.buffered.start(0) < player.currentTime - 40) {
        ready = event(sb, "updateend");
        sb.remove(0, player.currentTime - 10);  // forget what has been played
        await ready;
      }
      steer(sb);
    }
  }
  // Keep about `target` seconds in hand by playing slightly faster or slower (the pitch stays the same)
  function steer(sb) {
    if (!playing || !sb.buffered.length) return;
    const end = sb.buffered.end(sb.buffered.length - 1), ahead = end - player.currentTime;
    if (ahead > target + 3) player.currentTime = end - target;        // e.g. after the phone has slept
    else if (ahead > target + 0.4) player.playbackRate = 1.06;
    else if (ahead < target - 0.4) player.playbackRate = 0.94;
    else if (Math.abs(ahead - target) < 0.1) player.playbackRate = 1;
  }
  feed().catch(() => {
    if (mine !== session) return;
    if (playing) { failed(mine, "Forbindelsen blev afbrudt. Tryk på Lyt med for at prøve igen."); return; }
    stopFast(); stopFast = null;
    playPlain(mine);                      // could not start this way: try the plain player
  });
}

btn.addEventListener("click", () => {
  const wasOn = btn.classList.contains("on");
  stopPlayer();
  if (wasOn) { setListening(false); return; }
  setListening(true, "Forbinder …");
  (FAST ? playFast : playPlain)(session);
});
player.addEventListener("error", () => {
  if (!stopFast && btn.classList.contains("on") && player.getAttribute("src"))
    failed(session, "Forbindelsen blev afbrudt. Tryk på Lyt med for at prøve igen.");
});
setListening(false);

setInterval(renderAir, 1000);
pollNet();
pollSignal();
