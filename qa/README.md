# Independent validation

Run `node --test qa/system.test.js` and `node qa/evaluate.js` from the root with Node 24. The latter warms up once, times ten passes with nearest-rank quantiles, and exits nonzero on mismatches or invalid returned plans. It includes parse, generation, validation, estimation and offline ranking. Excludes UI, model downloads and rendering. Every case has equal weight, including quick rejections.

The synthetic regression set has 30 expected matches, 15 needing clarification and 15 expected to have no compatible result under the current template limits and illustrative ₹20,000/m² rate. Cases 01–10 form five paraphrase pairs. Price boundary tests use the computed cost and one rupee less. These expectations test software behavior only. Passing does not establish feasibility under Indian building rules. The validator rechecks returned plans only, so its denominator excludes any rejected internally.

## Recommendation study, pending independent review

Freeze the code SHA, rate, dataset and candidate snapshots. Use the same pool for each method per query, including mismatched distractors. Blind two reviewers to method and order. Grade each candidate from 0 (incompatible) through 3 (excellent), adjudicate disagreements and archive reasons. Keep paraphrases together across splits. Evaluate keyword token overlap, hard filtering in fixed candidate order, pretrained semantic similarity, and constraint filtering followed by hybrid scoring. Record model revision and bytes. Do not count injected scores as inference.

For queries with relevant candidates report macro precision@3 (grade ≥2 hits divided by three, missing slots zero) and NDCG@3 (gain 2^grade − 1, discount log2(rank + 1), normalize by ideal ordering). Report separately hard constraint passes per returned plan, correct abstentions per verified infeasible query, invalid plans per returned plan, rooms reachable from entry through doors per room, and exact INR totals per independently priced example. Report denominators, missing judgments and clarification outcomes.

## Windows 11 laptop checklist, unmeasured

1. Record SHA, Windows and browser versions, GPU driver, power mode, RAM, device pixel ratio and acceleration status. Use AC power, 1920×1080 at 100% zoom, close other applications. Run npm ci, npm test, npm run build and npx vite preview. Record raw and gzip chunk sizes.
2. In a fresh browser profile record five cold and five warm loads. Save Network transfers by model, JS and assets. Time navigation to usable input and case 09 selection to first rendered frame. Use Performance traces for 30 seconds each of orbit and walking. Record presented frames per second, long frames, process memory and GPU memory. Capture draw calls with renderer.info.render.calls when exposed. Mark unavailable counters unmeasured.
3. Compare dimensions, windows and door locations in plan and scene. Toggle roof, reset camera, check furniture. Paint each side separately. Verify price remains unchanged for colour alone. Verify upgrade delta, undo and redo. Test guided and manual movement, mouse look, a solid wall, an open doorway, Escape and denied pointer lock.
4. Save, reload, export and import in a separate profile. Compare IDs, room schedule, colour, estimate and preview. Try malformed JSON and an unsupported schema. Verify no previous project is lost. Check print preview, narrow viewport, keyboard focus and offline operation after initial load.
5. Repeat scene open and close 20 times. Compare settled memory, canvases, event listeners and WebGL contexts before and after. Archive traces and failures with steps, expected and actual results. Report cloud measurements separately.

## Optional browser regression

After npm run build, use a separate Python environment with Playwright installed. Run python -m playwright install chromium, then python scripts/browser.py from the project root. Set ANGAN_CHROMIUM to use a compatible existing Chromium executable instead. No Python dependency is needed to run the app.

The test serves only dist on a temporary loopback port and uses a fresh profile. It checks budget refusal, six choices, missing and included finish quotes, net wall charges, wall changes, undo/redo, 3D controls, device deferral, PDF generation, local restore, invalid import rejection, separate imported copies and mobile overflow. Software WebGL checks interaction only. Inspect visual output, print pagination, keyboard navigation and GPU performance separately.

Run node qa/evaluate.js --expanded for the six-template catalogue and local GloVe ranking. This warms the vector table in memory, skips network and JSON parsing during timing and counts matched briefs using semantic scores. Cases requiring clarification stop before ranking. The default run retains three templates and rule ranking for historical comparison. Neither run measures human relevance.

## Optional automated laptop run

After building, with Python Playwright and desktop Chrome installed, run `python scripts/browser.py --benchmark` from the root in Windows. To use Chromium set `$env:ANGAN_CHROMIUM` to its executable path first. Keep the window visible and foreground. Without this option the script runs the headless software smoke suite.

The visible run leaves graphics selection to Chrome. Inspect the reported WebGL renderer before attributing results to a GPU. SwiftShader and llvmpipe indicate software rendering. A hidden renderer leaves hardware attribution unresolved. Record the viewport and actual drawing buffer.

Each of 20 cycles opens the first recommended plan, measures Orbit click to visible canvas plus two animation callbacks, then checks canvas removal on return to Compare. This includes automation overhead and approximates scene readiness. The first cycle holds W for five seconds, possibly reaching a wall. Frame intervals describe browser callbacks during input. Confirm presented FPS separately in a trace. JS heap samples after close may be rounded or absent and include uncollected garbage. They cannot establish GPU memory usage or leak freedom.
