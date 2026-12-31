// Ask: posts the question to /api/ask and shows the answer with its numbered sources. Before the
// first question it shows a real earlier answer (data/example.json), labelled as such.
// When the live model is off (no key, a rejected key, a spent limit), /api/health says so and the
// page says it up front: the stored answers and search keep working, typed questions are paused.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const out = document.getElementById("askout"), list = document.getElementById("asksrc"), form = document.getElementById("askf"), input = document.getElementById("askq");

function render(body, q, earlier) {
  const ans = esc(body.answer).replace(/\[(\d+)\]/g, (m, n) => `<sup><a href="#src${n}" class="cite">${n}</a></sup>`);
  const src = body.sources.map(s => {
    const link = s.ticker ? `<a href="browse.html#${encodeURIComponent(s.ticker)}/${encodeURIComponent(s.risk.split(".")[1])}">${esc(s.ticker)}</a>` : "";
    const year = s.kind === "theme" ? "count across the 102 companies" : s.kind === "previous" ? "last year's filing" : "this year's filing";
    return `<li id="src${s.n}"><span class="src__n">${s.n}</span><div><p class="src__who">${[link, year, esc(s.title)].filter(Boolean).join(" · ")}</p><blockquote>${esc(s.text)}</blockquote></div></li>`;
  }).join("");
  const u = body.usage || {};
  out.innerHTML = `<p class="ask-q">${earlier ? "An earlier question: " : ""}${esc(q)}</p>
    <div class="ask-a"><p>${ans}</p></div>
    <p class="ask-meta">${esc(body.model || "")} · ${((u.ms || 0) / 1000).toFixed(1)} s · $${(u.usd || 0).toFixed(4)} · ${body.sources.length} cited sentence${body.sources.length === 1 ? "" : "s"}</p>`;
  list.innerHTML = src;
}

// The example buttons are answered from data/examples.json (made once by api/_tools/examples.mjs),
// so clicking one never calls the model. Typed questions go to /api/ask.
let examples = null;
const loadExamples = () => (examples ??= fetch("data/examples.json").then(r => (r.ok ? r.json() : { answers: {} })).catch(() => ({ answers: {} })));

// One free check per visit (api/health.js lists models, no tokens). Anything but ok = paused.
const live = fetch("/api/health", { cache: "no-store" }).then(r => r.ok).catch(() => false);
const PAUSED = "Live questions are paused right now. The stored questions below still show real answers, and search covers every filing.";
live.then(on => {
  if (on) return;
  const note = document.createElement("p");
  note.className = "ask-wait ask-paused";
  note.textContent = PAUSED;
  form.insertAdjacentElement("afterend", note);
});

async function ask(q) {
  const pre = (await loadExamples()).answers?.[q];
  if (pre) return render(pre, q, true);
  if (!(await live)) {
    out.innerHTML = `<p class="ask-wait">${esc(PAUSED)} <a class="link" href="browse.html#?q=${encodeURIComponent(q.split(" ").slice(0, 3).join(" "))}">Search the text instead</a></p>`;
    list.innerHTML = "";
    return;
  }
  out.innerHTML = `<p class="ask-wait">Searching both years of filings…</p>`;
  list.innerHTML = "";
  try {
    const r = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.message || "Ask is unavailable right now.");
    render(body, q, false);
  } catch (e) {
    out.innerHTML = `<p class="ask-wait">${esc(e.message)} <a class="link" href="browse.html#?q=${encodeURIComponent(q.split(" ").slice(0, 3).join(" "))}">Search the text instead</a></p>`;
  }
}

form.addEventListener("submit", e => { e.preventDefault(); const q = input.value.trim(); if (q.length >= 8) ask(q); else input.focus(); });
document.querySelectorAll(".ask-try [data-q]").forEach(b => b.addEventListener("click", () => { input.value = b.dataset.q; ask(b.dataset.q); }));
// The example answer is written into ask.html at build time, so it shows without script.
