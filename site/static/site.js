// Home page search (loads a small station index on first focus) and the state page filter.
(() => {
  const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const base = document.querySelector('link[rel="icon"]').getAttribute("href").replace(/static\/favicon\.svg$/, "");

  document.querySelectorAll("[data-search]").forEach((input) => {
    const box = input.parentElement.querySelector("[data-results]");
    let index = null;
    const load = () => index || (index = fetch(base + "static/search.json").then((r) => r.json()));
    input.addEventListener("focus", load);
    input.addEventListener("input", async () => {
      const q = norm(input.value);
      if (q.length < 2) { box.hidden = true; return; }
      const data = await load();
      const words = q.split(" ");
      const bare = (n) => norm(n.replace(/^Tides near /, ""));
      const hits = data.s.filter(([name, st, , , , alias, aka]) => { const n = norm(`${name} ${st} ${alias || ""} ${aka || ""}`); return words.every((w) => n.includes(w)); })
        .sort((a, b) => bare(b[0]).startsWith(q) - bare(a[0]).startsWith(q) || (b[5] === "town") - (a[5] === "town")).slice(0, 10);
      box.innerHTML = hits.length
        ? hits.map(([name, st, path]) => `<a href="${data.base}${path}${input.dataset.suffix || ""}">${name.replace(/</g, "&lt;")} <span>${st}</span></a>`).join("")
        : `<div class="none">No station matches. Try the nearest town or bay, or <a href="${base}states/">browse by state</a>.</div>`;
      box.hidden = false;
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { const a = box.querySelector("a"); if (a) location.href = a.href; }
    });
  });

  document.querySelectorAll("[data-filter]").forEach((input) => {
    const items = [...document.querySelectorAll("[data-n]")];
    input.addEventListener("input", () => {
      const q = norm(input.value);
      items.forEach((li) => { li.hidden = q && !norm(li.dataset.n).includes(q); });
    });
  });

  // State station lists: search, type chips and sort (A to Z, nearest, best fishing). Nothing changes until used.
  document.querySelectorAll("[data-list-tools]").forEach((tools) => {
    const list = document.querySelector(tools.dataset.target);
    if (!list) return;
    const items = [...list.children], q = tools.querySelector("[data-lq]"), sort = tools.querySelector("[data-lsort]");
    const count = tools.querySelector("[data-lcount]"), chips = [...tools.querySelectorAll("[data-k]")];
    let kind = "", here = null;
    const rad = Math.PI / 180;
    const dist = (li) => { if (!here) return 0; const [a, b] = li.dataset.ll.split(",").map(Number);
      return 3958.8 * 2 * Math.asin(Math.sqrt(Math.sin((a - here[0]) * rad / 2) ** 2 + Math.cos(a * rad) * Math.cos(here[0] * rad) * Math.sin((b - here[1]) * rad / 2) ** 2)); };
    const keys = { n: (li) => li.dataset.n, b: (li) => -Number(li.dataset.b), near: dist };
    const apply = () => {
      const t = norm(q.value), k = keys[sort.value];
      let shown = 0;
      items.forEach((li) => { const ok = (!t || norm(li.dataset.n).includes(t)) && (!kind || li.dataset.k === kind); li.hidden = !ok; if (ok) shown++; });
      items.slice().sort((x, y) => { const a = k(x), b = k(y); return a < b ? -1 : a > b ? 1 : 0; }).forEach((li) => list.appendChild(li));
      list.classList.toggle("ranked", sort.value !== "n");
      count.textContent = shown === items.length ? `Showing all ${items.length} spots` : shown ? `Showing ${shown} of ${items.length} spots` : "No spots match. Try another name.";
      if (sort.value === "near" && here) count.textContent += " · nearest first";
    };
    q.addEventListener("input", apply);
    chips.forEach((c) => c.addEventListener("click", () => { kind = c.dataset.k; chips.forEach((x) => x.classList.toggle("on", x === c)); apply(); }));
    sort.addEventListener("change", () => {
      if (sort.value !== "near" || here) return apply();
      if (!navigator.geolocation) { sort.value = "n"; count.textContent = "Your browser can't share a location."; return; }
      count.textContent = "Finding your location…";
      navigator.geolocation.getCurrentPosition(({ coords }) => { here = [coords.latitude, coords.longitude]; apply(); },
        () => { sort.value = "n"; apply(); count.textContent = "Location is blocked or unavailable, so the list stays A to Z."; },
        { timeout: 10000, maximumAge: 600000 });
    });
  });

  // King tide times: search, month chips and sort on one long table.
  document.querySelectorAll("[data-kt-tools]").forEach((tools) => {
    const tbody = document.querySelector("table.kt-spots tbody");
    if (!tbody) return;
    const rows = [...tbody.rows], q = tools.querySelector("[data-kt-q]"), sort = tools.querySelector("[data-kt-sort]");
    const count = tools.querySelector("[data-kt-count]"), chips = [...tools.querySelectorAll("[data-m]")];
    let month = "";
    const key = { d: (r) => r.dataset.d + r.dataset.n, n: (r) => r.dataset.n, h: (r) => -parseFloat(r.dataset.h), a: (r) => -parseFloat(r.dataset.a) };
    const apply = () => {
      const t = norm(q.value), k = key[sort.value];
      let shown = 0;
      rows.forEach((r) => {
        const ok = (!t || norm(r.dataset.n).includes(t)) && (!month || r.dataset.m.split(" ").includes(month));
        r.hidden = !ok; if (ok) shown++;
      });
      rows.slice().sort((x, y) => { const a = k(x), b = k(y); return a < b ? -1 : a > b ? 1 : 0; }).forEach((r) => tbody.appendChild(r));
      count.textContent = shown === rows.length ? `Showing all ${rows.length} spots` : shown ? `Showing ${shown} of ${rows.length} spots` : "No spots match. Try another month or name.";
    };
    q.addEventListener("input", apply);
    sort.addEventListener("change", apply);
    chips.forEach((c) => c.addEventListener("click", () => { month = c.dataset.m; chips.forEach((x) => x.classList.toggle("on", x === c)); apply(); }));
    // Tall table lives in a scroll box; "Show all" lets it grow to full length.
    const box = document.querySelector("[data-kt-box]"), more = document.querySelector("[data-kt-more]");
    if (box && more && box.scrollHeight > box.clientHeight + 40) {
      more.hidden = false;
      more.addEventListener("click", () => { const open = box.classList.toggle("open"); more.textContent = open ? "Show fewer" : `Show all ${rows.length} spots`; if (!open) box.scrollIntoView({ block: "nearest" }); });
    }
    if (box) box.addEventListener("scroll", () => {
      box.classList.toggle("scrolled", box.scrollTop > 4);
      box.classList.toggle("end", box.scrollTop + box.clientHeight >= box.scrollHeight - 4);
    }, { passive: true });
    // The page is built soonest-first, so nothing moves or hides until the visitor uses a control (search engines see every row).
  });

  // "Find tides near me": nearest stations to the browser's location, from the same index.
  document.querySelectorAll("[data-locate]").forEach((btn) => {
    const msg = document.querySelector("[data-locate-msg]");
    const say = (html) => { msg.innerHTML = html; msg.hidden = false; };
    const rad = Math.PI / 180;
    const miles = (a, b, c, d) => 3958.8 * 2 * Math.asin(Math.sqrt(Math.sin((c - a) * rad / 2) ** 2 +
      Math.cos(a * rad) * Math.cos(c * rad) * Math.sin((d - b) * rad / 2) ** 2));
    btn.addEventListener("click", () => {
      if (!navigator.geolocation) { say("Your browser can't share a location. Try the search box instead."); return; }
      say("Finding your location…");
      navigator.geolocation.getCurrentPosition(async ({ coords }) => {
        const data = await fetch(base + "static/search.json").then((r) => r.json());
        const near = data.s.filter((s) => s[5] !== "town").map((s) => [miles(coords.latitude, coords.longitude, s[3], s[4]), s])
          .sort((a, b) => a[0] - b[0]).slice(0, 3);
        if (!near.length || near[0][0] > 150) { say("No tide stations within 150 miles of you. Try the search box."); return; }
        say("Nearest: " + near.map(([d, s]) => `<a href="${data.base}${s[2]}${btn.dataset.suffix || ""}">${s[0].replace(/</g, "&lt;")}</a> (${Math.round(d)} mi)`).join(" · "));
      }, () => say("Location is blocked or unavailable. Try the search box instead."), { timeout: 10000, maximumAge: 600000 });
    });
  });

  // Live "Right Now" rising/falling tide indicator on homepage spot cards.
  const nowSec = Math.floor(Date.now() / 1000);
  document.querySelectorAll(".spot[data-evs]").forEach((card) => {
    const out = card.querySelector("[data-spot-live]");
    if (!out) return;
    const evs = card.dataset.evs.split(",").filter(Boolean).map((p) => {
      const [ts, k] = p.split(":");
      return { t: Number(ts), k };
    }).sort((a, b) => a.t - b.t);
    const next = evs.find((e) => e.t > nowSec);
    if (!next) return;
    const mins = Math.max(1, Math.round((next.t - nowSec) / 60));
    const h = Math.floor(mins / 60), m = mins % 60;
    const span = h ? `${h}h ${m}m` : `${m}m`;
    const rising = next.k === "H";
    out.classList.toggle("falling", !rising);
    out.textContent = rising ? `▲ Rising · High in ${span}` : `▼ Falling · Low in ${span}`;
    out.hidden = false;
  });
})();
