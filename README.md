# OV8ERA public site

Source of https://ov8era.github.io: operational information about the OV8ERA 2 m repeater and the
TG 238 network, for any ham. Plain HTML and CSS, served as is by GitHub Pages (no build step).

- The site is in Danish only (one set of pages at the root).
- `style.css`: shared styles (light and dark).
- `apps.html`: guide to the phone app SVXConnect (login, settings, troubleshooting). Prices and system
  requirements were read from the app stores in December 2026.
- `hotspot.html`: the hotspot user manual in Danish, a translation of `docs/USER_MANUAL.md` (repo
  OZ3CC/svxLink_HotSpot) without its annex. Its section "SvxLink in
  brief" is on `network.html` instead. When the English manual changes, change this page too.
- `theme.js`: the light/dark button in the menu. Without a choice the site follows the device.
- After changing `live.js`, `theme.js` or `style.css`, change the `?v=...` after their names in every page. Otherwise
  browsers can combine a new page with an old saved copy for up to 10 minutes.
- Edit a page directly on github.com (pencil icon, then Commit changes); GitHub Pages republishes it
  within a minute or two.

Rules:
- Nothing private on this public site: no IP addresses, passwords, keys, Wi-Fi details, site access
  details or users' personal data.
- Live data comes from https://ov8era.duckdns.org. The front page's Live box (`live.js`) reads its public
  status, telemetry and audio stream; everything else is linked. MainFrame must allow this site to read
  the data (`Access-Control-Allow-Origin` in `web/install_web.sh`, repo OZ3CC/svxLink_Reflector).
