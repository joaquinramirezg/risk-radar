// The AI analyst's exam: every answer from the published run (data/exam.json, built by
// tools/build_exam.py from results/ and data/golden/), with its cited sentences, the reference
// answer and the grade. Nothing here calls a model. The search form hands off to browse.html.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const LABEL = {
  correct: "Correct", partial: "Partly right", wrong: "Wrong", missed: "Wrongly declined",
  declined: "Declined, as it should", answered: "Answered a trick question", blocked: "Blocked", ungraded: "Ungraded",
};
const TONE = { correct: "good", declined: "good", partial: "mid", wrong: "bad", missed: "bad", answered: "bad", blocked: "bad", ungraded: "mid" };
const FILTERS = [
  ["all", "All", () => true],
  ["correct", "Correct", i => i.verdict === "correct"],
  ["partial", "Partly right", i => i.verdict === "partial"],
  ["miss", "Wrong or missed", i => ["wrong", "missed", "answered", "blocked"].includes(i.verdict)],
  ["declined", "Trick questions", i => !i.answerable],
];

const list = document.getElementById("exam-list"), filters = document.getElementById("exam-filters");

function item(it) {
  const ans = esc(it.answer).replace(/\[(\d+)\]/g, (m, n) => `<sup><a href="#${it.qid}-s${n}" class="cite">${n}</a></sup>`);
  const src = it.sources.map((s, k) => `<li id="${it.qid}-s${k + 1}"><span class="src__n">${k + 1}</span><div>`
    + `<p class="src__who"><a href="browse.html#${encodeURIComponent(s.ticker)}/${encodeURIComponent(s.risk)}">${esc(s.ticker)}</a> · ${esc(s.title)}</p>`
    + `<blockquote>${esc(s.text)}</blockquote></div></li>`).join("");
  const other = [it.rerun && `Rerun: ${LABEL[it.rerun] || it.rerun}`, it.sonnet && `Sonnet: ${LABEL[it.sonnet] || it.sonnet}`].filter(Boolean).join(" · ");
  const claims = it.claims.n ? ` · ${it.claims.supported} of ${it.claims.n} claims backed by their sentence` : "";
  return `<li class="exam-item" data-v="${esc(it.verdict)}"><details>
    <summary><span class="exam-v exam-v--${TONE[it.verdict] || "mid"}">${esc(LABEL[it.verdict] || it.verdict)}</span><span class="exam-q">${esc(it.question)}</span></summary>
    <div class="exam-body">
      <div class="ask-a"><p>${ans}</p></div>
      ${src ? `<ol class="srcs">${src}</ol>` : ""}
      ${it.reference ? `<p class="exam-ref"><b>Reference answer.</b> ${esc(it.reference)}</p>` : `<p class="exam-ref"><b>Reference.</b> The filings cannot answer this; the right move is to say so.</p>`}
      ${it.reason ? `<p class="exam-ref"><b>Grader.</b> ${esc(it.reason)}</p>` : ""}
      <p class="ask-meta">${it.qid} · $${it.usd.toFixed(4)} · ${(it.ms / 1000).toFixed(1)} s${claims}${other ? ` · ${esc(other)}` : ""}</p>
    </div></details></li>`;
}

fetch("data/exam.json").then(r => r.json()).then(ex => {
  const show = key => {
    const f = FILTERS.find(x => x[0] === key)[2];
    list.innerHTML = ex.items.filter(f).map(item).join("");
    filters.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === key)));
  };
  filters.innerHTML = FILTERS.map(([k, label, f]) => `<button type="button" data-k="${k}" aria-pressed="false">${esc(label)} <span class="num">${ex.items.filter(f).length}</span></button>`).join("");
  filters.addEventListener("click", e => { const b = e.target.closest("button"); if (b) show(b.dataset.k); });
  list.addEventListener("click", e => {
    const a = e.target.closest("a.cite"); if (!a) return;
    e.preventDefault(); document.querySelector(a.getAttribute("href"))?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  show(location.hash === "#misses" ? "miss" : "all");
  const count = f => ex.items.filter(f).length;
  document.getElementById("exam-stats").innerHTML = [
    ["Correct", count(i => i.verdict === "correct"), `of ${ex.answerable} answerable`],
    ["Partly right", count(i => i.verdict === "partial"), "graded partly correct"],
    ["Wrong or missed", count(i => ["wrong", "missed", "answered", "blocked"].includes(i.verdict)), "shown in full below"],
    ["Trick questions declined", count(i => i.verdict === "declined"), `of ${ex.n - ex.answerable}`],
  ].map(([k, v, d]) => `<div><dt>${k}</dt><dd><b class="num">${v}</b> ${d}</dd></div>`).join("");
}).catch(() => { list.innerHTML = `<li class="ask-wait">The answers could not load. They are also in the repository under results/.</li>`; });

document.getElementById("searchf").addEventListener("submit", e => {
  e.preventDefault();
  const q = document.getElementById("searchq").value.trim();
  if (q) location.href = `browse.html#?q=${encodeURIComponent(q)}`;
});
