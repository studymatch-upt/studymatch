# Report: from tool outputs to PDF

```
quality/output/<stage>/...  --build_model.py-->  model.json  --make_report.py-->  quality-report.pdf
   (tool formats)              parsers/ + thresholds.json          template.html + style.css + charts.py
```

| File | Role |
|---|---|
| `parsers/*.py` | One module per tool format. Paths in, plain dicts out. No thresholds, no statuses. |
| `build_model.py` | Calls the parsers, applies `quality/thresholds.json`, decides each section's status and the verdict, writes `model.json`. Also writes `quality/baseline.json` with `--write-baseline`. |
| `make_report.py` | Renders `model.json` through `template.html` + `style.css` with WeasyPrint. Computes nothing. |
| `charts.py` | Hand-written SVG charts (line, grouped bars, coverage meter). |

Render a demo report without running any tool (uses the test fixtures):

```bash
quality/.venv/bin/python quality/report/build_model.py --output-dir quality/tests/fixtures/output --out /tmp/model.json --baseline none
quality/.venv/bin/python quality/report/make_report.py --data /tmp/model.json --out /tmp/demo.pdf
```

Every section in the model has `status` (`pass|fail|warn|not_run`), `has_data`, `sources`,
`ran_at`, `reason` and `findings`. `has_data: false` means "print the reason instead of the
content", which is how a skipped or crashed stage ends up in the PDF without breaking it.
