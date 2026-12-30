# ANGAN AI | Release audit | 30 December 2026

**Decision**  Suitable for a supervised local demonstration. Hold final academic acceptance and public release. No main merge or external deployment. Scope is a conceptual single-storey design study.

The original ANGAN_MASTER_PROMPT.pdf sets seven product goals plus evaluation requirements. The Control Centre sections 00–04, 06–07, 09 and 12–14 record the project scope, JavaScript architecture, licence notes, risks and handoffs. Reviewed integration/capstone cae12f10 plus PR #10 at 248ff4df and the validation fixes in this candidate. The accompanying archive records the exact tested commit.

## Original vision compared with implementation

| Goal | Evidence | Gap |
|---|---|---|
| Brief and correction | Rules extract dimensions, budget and preferences. Editable review and explicit location capture. | Partial. No conversational edits or Ollama versus Gemini comparison. Confirm defaults and negation manually. |
| Three to six recommendations | Six options for the Hyderabad 3BHK. Hard filtering before semantic scoring. Houses, villas and single apartment units supported. | Partial. Six template variants rather than 15–20 independently designed layouts. Tight briefs can yield fewer options. Facing is front metadata. |
| Synchronized plan and model | SVG and Three.js consume one project. Assembly, roof, furniture, openings and constrained partition edits are connected. | Core delivered. Procedural assets replace Kenney kits. No unrestricted floor editing. |
| Wall customization | Opposite-face brick and timber colours survived browser save, reload and reset. Finish quotes affect the estimate. | Core delivered. A colour change alone carries no premium. |
| Walkthrough | Keyboard and touch handlers, collision tests, guided views and repeat visits. | Functional. Target laptop performance and physical accessibility unverified. |
| Itemised cost | Footprint rate plus measured finishes, furniture, upgrades, bounds and contingency. | Partial. No surveyed Hyderabad rates or construction bill of quantities. No gable premium. Land, fees and exceptional work excluded. |
| Smart-home and city guidance | Conditional rules explain wet-room, parking, roof and related opportunities. Unknown prices stay unpriced. | Partial. User quotes needed. No live city integration or verified savings. |
| Save and export | Browser library, JSON restore, print summary and PDF browser check. | Origin-specific localStorage rather than IndexedDB. Export before changing browser or port. |
| Research and evaluation | Blinded study tools, semantic and rule baselines and synthetic cases. | Open. Study currently has 30 eligible briefs. Need at least 50 independently rated requests, NDCG@3, graded extraction accuracy, final report and viva evidence. The requested full repository, asset and literature comparisons are not established by the release tree. |

## Independent follow-up on integration 9e4101a9

Review branch `release/audited-fixes` includes B1’s cost and snapshot checks. Its changes correct mixed crore/lakh input, a redundant entrance and access paths through planting or parking, large-plot clipping and linked-worktree counting. Studio uses the shared pricing adapter. No schema changes.

- Clean Node 24.24.0 lockfile installation, production build, 73 tests and the Chromium smoke suite passed. 32 of 69 functional files. The 60 synthetic briefs yielded 90 standard and 178 expanded acceptances. Both runs had zero mismatches and zero invalid results. Median/p95 were 0.99/2.50 ms and 2.16/5.43 ms respectively. No independent relevance scores follow from synthetic acceptance.
- Additional matrix of 400 combinations of property, BHK, plot, kitchen, attached bathrooms and outdoor features. 76 had no returned plan. Across 1,762 generated cases no rectangular overlap, door-graph disconnection, duplicate ordered room rectangles within a brief or entry-strip conflict remained. The sweep previously exposed 24 path conflicts. This checks generated samples, not arbitrary furniture arrangements or accessible circulation.
- Independent totals matched for all 1,762 cases using roof rectangle area at ₹22,000/m², the first exterior face net of openings at ₹350/m² for brick and 5% contingency. Illustrative test inputs only. User-edited rates, explicit zero and missing quotes, restore and undo are exercised in Chromium.
- At 1600×1000 with headless SwiftShader, a four-second W-key sample measured 12.1 animation callbacks/s. This is a scheduling observation, not displayed GPU frames. The 30 FPS Windows laptop acceptance gate remains open. Production viewer chunk about 604 kB before gzip, lazy loaded.
- Re-downloaded the Gensim source archive. Its catalogue checksum matched and all 6,300 component values in the 126 shipped rows matched exactly. The source citation and catalogue link are in the distribution notices. No project-wide redistribution licence identified.
- Six matched screenshots cover mixed budgets, Side salon entry and the 200 m plot stress case. The same Chromium session restricted application requests to loopback. The browser suite also aborted the vector request and verified rule fallback. No test implies a cold offline npm installation.

## Earlier B1 results at 9e4101a9

- Clean npm ci in a fresh directory using the lockfile and available npm cache. Linux Node 24.24.0 and npm 11.21.3. Production build passed. 32 functional files including tests, scripts and .gitignore. Limit 69. No new runtime packages.
- 68 tests passed. The same 60 synthetic briefs ran in two modes. Standard accepted 90 plans, expanded accepted 178. Both had zero invalid returns or classification mismatches. Median and p95 per evaluation were 0.96 and 2.54 ms, then 2.06 and 5.81 ms. These timings exclude UI and real network retrieval.
- Independent geometry sweep across 288 input combinations returned 934 plans and 7,038 rooms. 103 inputs had no plan. No detected overlap, footprint-area disagreement, plot escape, bedroom-count errors or rooms disconnected from the exterior door graph. This does not certify door swings, structural feasibility, code compliance or wheelchair circulation.
- Independent arithmetic in INR matched 100,000 base + 2,600 finishes + 3,000 furniture + 1,000 upgrades plus 10% contingency = 117,260. Scenario range 106,260–128,260. Browser brick adjustment 1,466. Default 22,000/m² and striped finish 180/m² are illustrative allowances.
- Chromium 141 production smoke passed including comparison, editing, persistence, recovery, pricing, assembly, export and concurrent saves. Blocked all external requests and local vectors.json on reload. Rule ranking, 3D and local save continued. A local server is required. No claim of cold offline installation or hosted offline caching.
- Headless SwiftShader adaptation of scripts/browser.py --benchmark, 1920×1080 viewport, 871×711 buffer, 20 openings. Median scene time 752.5 ms, maximum 978 ms. Five seconds walking yielded 291 animation callbacks, 58.2/s, p95 interval 16.8 ms. Callbacks do not prove rendered FPS. Repeat the documented visible Windows RTX 3050 test for the 30 FPS gate.

## Code and provenance

No fabricated AI service, fixed recommendation list or random price generator identified. The home preview and sample briefs are examples. Parsing uses rules. Ranking uses local cosine similarity over 126 finite 50-dimensional GloVe rows with rule fallback. The approved implementation uses plain JS modules, SVG, Three.js and Vite. No React, server, paid key, training or WASM required. The study CLI is intentionally separate. Shared area and pricing modules serve the application. Import and geometry checks intentionally overlap at input boundaries. No unused direct npm dependency identified.

Three 0.188.0 and Vite 7.3.8 installed with MIT declarations. Lockfile package licences include MIT, ISC and BSD-3-Clause. The production build writes THIRD-PARTY-NOTICES.txt. Geometry is procedural. No imported editor, model kit or research floor-plan dataset was found. No project-wide grant for third-party redistribution was established. Preserve notices and confirm rights before public distribution.

Credit Jeffrey Pennington, Richard Socher and Christopher D. Manning, [GloVe: Global Vectors for Word Representation](https://aclanthology.org/D14-1162/), EMNLP 2014. The [Gensim catalogue](https://github.com/piskvorky/gensim-data/blob/master/list.json) lists PDDL for glove-wiki-gigaword-50. See [retrieval notes](retrieval.md). B1 did not recompute vector provenance in the earlier run. The follow-up above verified the exact subset. See [cost notes](../cost/README.md) for reference scope. Preserve academic attribution separately from software licences.

## Changes and installation

Integrated exterior framing and grounds from #10. Fixed stale README branch, negative upgrade differences hidden by rounding and malformed imports involving unsupported stairs, property, kitchen, facing, apartment outdoor features and wall reset colours. No v1 schema changes.

Install Node 24 and Git. Run from a fresh directory.

```sh
git clone --branch release/audited-fixes https://github.com/SubhashKumar14/Angan-AI-House-Designer.git
cd Angan-AI-House-Designer
npm ci
npm test
node qa/evaluate.js
node qa/evaluate.js --expanded
npm run build
npx --no-install vite preview --host 127.0.0.1
```

Open the printed local URL in a WebGL 2 browser. For optional browser tests install Python Playwright and its Chromium browser, then run python scripts/browser.py. See [QA instructions](../qa/README.md) for the laptop benchmark.
