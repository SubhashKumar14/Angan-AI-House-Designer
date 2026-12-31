# Phase 2 defect register · 31 December 2026

Baseline c4b7504b on integration/capstone. B4 owns independent regression. Severity reflects impact on selecting, costing or recovering a design. Evidence references the matching Phase 2 private evidence archive and the reproducible tests in this branch.

| ID / severity / owner | Reproduction | Expected | Observed before change | Evidence and disposition |
|---|---|---|---|---|
| 01 High · A2 | Parse a budget of 1 crore 20 lakh | ₹12,000,000 | Separate amounts could trigger a conflict | PR #11 mixed-budget regression fixed. Phase two browser journey includes this amount. |
| 02 High · A3 | Generate a parked home with a front gallery | One entrance with a clear approach | Duplicate entrances and path conflicts in earlier layouts | PR #11 entrance and parking tests passed. Does not certify wheelchair clearance. |
| 03 Medium · A4 | Orbit a very large plot | Whole plot visible on initial view | Camera limits clipped large sites | PR #11 camera tests passed. |
| 04 Medium · B2 | Submit 2BHK or 3BHK on a 40×60 ft plot with ₹55 lakh | Explicit confirmation | First parsed choice could be submitted despite a warning | Required confirmation and corrected input tested in phase_two. |
| 05 Medium · B2 | Compare six designs and inspect one drawing before choosing | Inspect room sizes without leaving compare | Small previews required opening Studio | Enlarge dialog, filter and sort verified in Chromium. See After-Preview. |
| 06 High · B3 | Add a premium covering on a gable | Charge the quoted slope area once and preserve unknown prices | Gable premium excluded without entry control | Added optional rate. Blank stays incomplete. Reloaded ₹125/m² fixture yielded ₹14,824. See After-Estimate and browser export check. |
| 07 Medium · B3 | Change the default striped finish allowance | Editable net face differential | Fixed UI allowance | Band rate ₹123 test persisted in JSON. CPWD selection switches to override after manual rate edits. |
| 08 Medium · B4 | Open and exit Walk three times on mobile | Canvas removed, prices stable | No leak reproduced in this run | Three exits passed. Rounded JS heap readings cannot rule out leaks. Windows graphics and extended memory trace remain open. |
| 09 High · B3 | Request verified Hyderabad private construction rates | Comparable dated residential contract and inclusions | No matching turnkey quote verified | Open data gap. Optional CPWD 2025 references retain scope. Enter a verified local quote before financial use. |

## Evidence limits

The 90 synthetic briefs include 60 eligible, 15 requiring clarification and 15 without compatible plans. The same inputs run in standard and expanded modes. They are not 180 independent requests. No reviewer scores have been collected. The two blinded packets each contain 417 candidates, including incompatible comparators. Keep study.json private. See docs/study.md and qa/README.md for independent scoring and the Windows test procedure.

The optional roofRate property extends existing pricing metadata without changing the project version. Omitted excludes the optional finish, null means unpriced and zero means included. Older clients may ignore the new premium. Recheck exported estimates on this branch.

## Catalogue integration follow-up · 31 December 2026

| ID / severity / owner | Reproduction | Expected | Observed | Resolution and evidence |
|---|---|---|---|---|
| 10 High · B2 | Type 4000000 one digit at a time into Maximum estimate on the PR #12 comparison page | ₹40 lakh filter | Input recreation moved the caret to the beginning, producing 0000004 in Chromium | Apply limit or press Enter. B4 browser suite checks 390 and 1600 px typing, no matches and clearing. |
| 11 Medium · B1 | Compare the study hybrid call and app on a brief with explicit room positions | Same preference cues | Study and evaluation omitted the brief argument | Forwarded the brief. Generated new blinded packets. The study retains its smaller controlled pool. |
