# Risk Radar

What the S&P 100 added to its 10-K risk warnings this year, an AI analyst
whose every graded answer is published, and 808 public predictions of what
each company adds next, graded as the filings land.

**Live: https://risk-radar-ten.vercel.app** · static site, no server, no API key · [project page](https://joaquinramirez.dev/projects/risk-radar/)

![Risk Radar demo: the S&P 100 board by risk theme, the AI analyst's graded exam, the forecast scorecard](docs/demo.gif)

## What it found

Every S&P 100 annual report (10-K, Item 1A risk factors) compared with last
year's, risk by risk. 80 of 102 companies added or expanded AI risk; 26 of the
53 that named ESG dropped the term. Every count on the site opens on the
sentences behind it.

## The AI analyst, graded

A small agent answers questions about the filings and must cite the exact
sentence behind every claim. It sat a 63-question exam (54 answerable, 9 that
the filings cannot answer) on Claude Haiku 5.5 at low effort. 95% bootstrap
intervals.

| Measure | Result |
|---|---|
| Answers correct, graded against the reference answer | 83% (72% to 93%) |
| Correct or partly correct | 94% (87% to 100%) |
| Claims fully backed by the sentence they cite | 80% (74% to 87%), 122 of 152 |
| Unanswerable questions declined | 9 of 9 |
| Answers citing text the search never returned | 0 |
| Cost per answer | $0.0006 |
| Typical / slowest-5% answer time | 2.3 s / 3.3 s |

Claude Sonnet 5.5 on the same questions: 93% correct, 89% of claims backed,
$0.0102 an answer. Paired against Haiku it answers 9 more in 100 correctly,
95% interval -2 to 20, at 18 times the cost, so Haiku stays. A stricter
grounding prompt on Haiku dropped correct answers to 72% and was reverted.

The test questions and reference answers were written by Claude (Opus 5.5)
from risk factors sampled one per company, and answers were graded by Claude
Sonnet 5.5. On 30 answers drawn at random and graded by hand (by me, the
author), the model grader gave the same verdict 26 times; where they differed
it was stricter 3 times and more lenient once, so the 83% is if anything
low. Every question and graded answer is in `data/golden/` and `results/`,
and on the site, misses included: https://risk-radar-ten.vercel.app/exam

## 808 predictions, graded in 2027

For each company and theme, the chance that its next 10-K adds or escalates
risk language on that theme: 808 forecasts across eight themes, frozen on
Nov 17 2026 (commit 950eaa9), before any of the filings they predict. A
forecast committed after a company's filing is refused by the scorer. The
scorecard fills in as the 2027 10-Ks land, most by Mar 1 2027:
https://risk-radar-ten.vercel.app/forecast.html#scorecard

Baselines: B0, each theme's share of companies that added it last year; B1,
that share split by whether the company's own mentions rose. Scored by Brier
score and log loss, out of sample (10 folds by company), with intervals from
resampling companies.

| Backtest (808 forecasts, 101 companies, last year's 10-Ks) | Brier | Log loss |
|---|---|---|
| B0, each theme's share | 0.182 (0.170 to 0.196) | 0.547 |
| B1, plus the company's own trend | 0.178 (0.165 to 0.193) | 0.536 |
| Logistic model | 0.166 (0.151 to 0.181) | 0.502 |

Model minus B0: -0.017 (-0.028 to -0.005). The strongest signal is how much
the last 10-K already says about a theme, then new 10-Q risk text on it.
30 of 102 companies wrote new risk text in a 10-Q since their latest 10-K;
the rest said there were no material changes or pointed back to the 10-K
(12, mostly banks and drug makers, have no 10-Q risk section at all), and 8
have filed no 10-Q yet. Disney's next 10-K was out before the forecast, so it
is not forecast.
The base rates assume next year's filings add each theme about as often as
this year's did; a year with far less AI or tariff news would break that.

## Decisions

- **Measure before shipping.** A question box over documents is common; how
  often it is right is not. The analyst shipped with its exam, a grader
  checked by hand, and its failures quoted.
- **The cheaper model, because the eval said so.** See the Sonnet comparison
  above.
- **No live model on the site.** A live question box meant an API key to keep
  valid and a budget to watch, for a few visitors a day. The model's real work
  happens offline, so the site shows that work: the exam page (`exam.html`,
  built by `tools/build_exam.py` from the committed results; the 63 answers
  cost $0.036) and search over every risk factor sentence in the browser
  (`site/data/search.json`). `api/` is excluded from the deploy
  (`.vercelignore`).
- **Forecasts that can be wrong in public.** Describing last year is easy to
  make look good. CI fails if a frozen forecast changes.

## A failure found in use

The exam asks about one company at a time, so it missed this: asked which
companies stopped mentioning ESG, the analyst said none had, while the board
shows 26 of 53. The counting tool covered six themes, and the data on terms
companies dropped (ESG, COVID-19) was never connected to it.
`api/_tools/eval_counts.mjs` asks the ten counts the board prints and passes an
answer only if it states the board's number and cites a sentence. Three runs
each, before and after connecting the data (`reports/counts_eval.json`):

| Counting questions | Before | After |
|---|---|---|
| All ten, three runs | 16 of 30 | 28 of 30 |
| ESG and COVID-19 (three questions, three runs) | 0 of 9 | 9 of 9 |

The two misses after the fix gave the right number without citing it. The
63-question exam, rerun after the fix
(`results/answers-claude-haiku-5-5-low-v4.jsonl`): 78% correct (67% to 89%),
9 of 9 unanswerable declined; paired against the published run, -6 points
(-17 to +6). None of the nine answers whose verdict moved called the changed
tool, so this is run-to-run variation at low effort, not the fix. The
published 83% stays the headline because the hand-grading check was done on it.

## How it works

1. `tools/fetch_filings.py` pulls the two latest 10-Ks per company from EDGAR;
   `tools/build_radar.py` splits Item 1A into risk factors, matches them
   year over year (bge-small, one-to-one, cosine >= 0.80), detects splits and
   merges, and labels each edit (new exposure, escalated, softened,
   boilerplate) with an LLM classifier.
2. `tools/build_ask_index.py` turns this year's risk factors into sentences
   with stable ids and ~1,000-character passages; `api/_tools/embed.mjs`
   embeds them offline with the same quantized model the agent's search loads.
3. `api/_lib/agent.js` is a small tool-using agent (`search_filings`, `get_company`, `compare_years`,
   `theme_trend`). Every sentence a tool returns gets a per-request number;
   the answer must cite those numbers, and any citation the tools did not
   return blocks the answer.
4. `api/_tools/eval.mjs` runs the exam through the same search and agent code.

The forecast pipeline:

    SEC_USER_AGENT="name email" python3 tools/fetch_10q.py   # 10-Qs, 8-K items, one older 10-K
    PYTHONPATH=src:tools python3 tools/extract_10q.py         # 10-Q Item 1A: updated / no_change / reference_only
    PYTHONPATH=src:tools python3 tools/forecast_features.py   # signals per company and theme
    PYTHONPATH=src:tools python3 tools/forecast.py            # backtest against the baselines
    PYTHONPATH=src:tools python3 tools/forecast.py --freeze   # done: frozen 2026-11-17, commit 950eaa9
    PYTHONPATH=src:tools python3 tools/score_forecast.py      # once 10-Ks land (data/outcomes.json)

Search methods compared (`node api/_tools/eval.mjs retrieval`):

| Search method | Right risk factor in top 5 | MRR |
|---|---|---|
| Keywords only (BM25) | 46% (33% to 59%) | 0.33 |
| Meaning only (bge-small embeddings) | 57% (44% to 70%) | 0.45 |
| Both, fused (RRF) | 59% (46% to 72%) | 0.50 |
| Both, limited to the company named | 83% (72% to 93%) | 0.73 |

Search numbers are from Linux x64, and CI fails if they stop reproducing. On a
Mac the same code scores 87% on the last row: ONNX arithmetic differs slightly
across CPUs and flips a few close rankings.

`.github/workflows/uptime.yml` loads every page and its data once a day; a
weekly job watches EDGAR for new 10-Ks. Page views are counted with Vercel Web
Analytics: no cookies, nothing stored on the visitor's device.

## Reproduce

    make test                                  # Python tests, no install
    node api/_tools/eval.mjs retrieval         # search ladder, no API key
    node api/_tools/eval.mjs answers claude-haiku-5-5 low   # needs ANTHROPIC_API_KEY
    node api/_tools/eval.mjs report            # writes site/data/eval.json
    python3 tools/build_exam.py                # writes site/data/exam.json
    node api/_tools/dev.mjs                    # local site on :8787

## Limits

- The exam questions, reference answers and change labels were written by AI
  models; 30 answers were graded by hand to check the grader, not the
  questions.
- The change classifier matched reference labels on 62.5% to 71% of 80
  sampled edits (kappa 0.47 to 0.59, before and after re-reading disputed
  labels; `reports/change_eval.json`), so theme counts carry that error.
- Of the 9 trick questions declined, the agent set its own abstain flag on 4;
  the other 5 are counted by an LLM decline judge, added after the first
  results. Each of those 5 answers does decline.
- All three misses are false "the filings do not say" answers. The citation
  check blocks sources the search never returned; it does not check that a
  sentence supports the claim (80% of claims are fully backed).
- The forecast's real score exists only after the 2027 filings, and its edge
  over the base rate is modest.
- The 10-Q risk factor section could not be read for 12 companies, mostly
  banks and drug makers.

How the project was built, step by step: `docs/VERSIONS.md`.
