# Independent layout review

Use the same Node 24 checkout throughout. Record the commit with git rev-parse HEAD. Run node study.js prepare ../angan-study in the project root with a fresh destination. Keep study.json private. It freezes the prompts, candidate snapshots and rankings and binds them to the pretrained model. The two standalone HTML files contain plans, requirements and grade controls. Give each reviewer only their assigned file. Do not commit completed ratings or share reviewer identities.

Each reviewer opens the assigned file in their own browser, grades every option against the brief and records a reason. Grade 0 means incompatible, 1 weak, 2 good, 3 excellent. Judge the shown plan and estimate. Do not infer structural compliance or accessibility. Progress uses browser storage where available. Keep the same browser and file path, and export grades before closing. The options are shuffled independently within each brief.

From the output directory, with the checkout path adjusted as needed, run:

```sh
node ../Angan-AI-House-Designer/study.js score study.json grades-A.json grades-B.json > first.json
```

If first.json lists disputes, preserve it and make a copy named resolved.json. An adjudicator should find each token in either HTML file, review both reasons, and complete only the grade and reason under grades for every disputed token. Repeat the score command with resolved.json as a fourth input and redirect to a new file. Never fill in missing reviewer data to obtain results.

This is a ranking study of the 60 match briefs. Each candidate pool has eligible expanded plans plus one incompatible same-property plan with a different bedroom count. Compare keyword overlap, hard filtering in fixed ID order, GloVe similarity alone, and the hybrid. All methods receive the same pool. Precision uses grade ≥2 in the top three divided by three. NDCG uses exponential gain and logarithmic rank discount. Macro averages exclude queries without any grade ≥2 and report the count. Violation rates count hard-filter failures among returned top-three items. This controlled pool does not estimate real-world prevalence. Run node qa/evaluate.js --expanded separately for clarification and rejection regressions. Do not claim ranking quality until ratings are independently collected.

### Catalogue integration revision

The blinded comparison deliberately keeps the controlled six-recipe pool for a manageable review burden. Hybrid scoring now passes the original brief to the ranking function so that positional and adjacency preferences are evaluated. It measures the ranking stage before family diversification, not the whole 30-layout catalogue. Prepare new packets and never combine scores from different versions. The separate catalogue regression checks eligibility and ordering execution without inferring human judgments.
