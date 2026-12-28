// Light/dark button in the menu. Without a choice the site follows the device (see style.css).
// Loaded in <head>, so a saved choice applies before the page is drawn.
"use strict";
{
  const root = document.documentElement;
  const device = matchMedia("(prefers-color-scheme: dark)");
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "dark" || saved === "light") root.dataset.theme = saved;
  } catch (e) {}
  document.addEventListener("click", event => {
    if (!event.target.closest("#theme")) return;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : device.matches;
    const next = dark ? "light" : "dark";
    // Same as the device: forget the choice, so the site follows the device again
    const same = (next === "dark") === device.matches;
    if (same) delete root.dataset.theme; else root.dataset.theme = next;
    try { if (same) localStorage.removeItem("theme"); else localStorage.setItem("theme", next); } catch (e) {}
  });
}
