#!/usr/bin/env python3
"""Render the StudyMatch quality report (HTML -> PDF with WeasyPrint).

    quality/.venv/bin/python quality/report/make_report.py \
        --data quality/report/sample_data.json \
        --out  quality/output/quality-report.pdf \
        [--html quality/output/quality-report.html]

Input is ONE JSON file, the "report model" (see README.md next to this file).
This script only lays the model out; it computes nothing except formatting and
charts. Turning tool outputs (jacoco.xml, results.jsonl, *.jtl, Sonar JSON,
mutations.xml...) into that model is the job of a separate build_model.py
(task P3-02), so the two halves can be tested on their own.

A section whose "status" is "not_run" is printed as "not run" with its reason,
so a skipped stage never breaks the report.
"""

import argparse
import json
import sys
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, StrictUndefined, select_autoescape

import charts

HERE = Path(__file__).resolve().parent


def pct(value, digits=1):
    """0.9689 -> '96.9%'. None -> '—'."""
    if value is None:
        return "—"
    return f"{value * 100:.{digits}f}%"


def num(value, digits=0):
    if value is None:
        return "—"
    if isinstance(value, int) or digits == 0:
        return f"{round(value):,}"
    return f"{value:,.{digits}f}"


def build_charts(model):
    """SVG strings for the template, built from the model's raw numbers."""
    out = {"meters": {}}
    cov = model.get("coverage", {})
    if cov.get("has_data"):
        out["meters"] = {c["name"]: charts.meter(c["ratio"] or 0, c.get("threshold")) for c in cov["counters"]}
    perf = model.get("performance", {})
    if perf.get("has_data"):
        ts = perf["timeseries"]
        out["p95_over_time"] = charts.line_chart(
            [{"name": "Baseline", "values": ts["baseline_p95_ms"]},
             {"name": "Load", "values": ts["load_p95_ms"]}],
            interval_s=ts["interval_s"],
            y_label=f"p95 response time per {ts['interval_s']} s window (ms)",
            shaded_until_s=ts.get("warmup_s"),
            shaded_label="warm-up (discarded from statistics)",
        )
        out["p95_by_endpoint"] = charts.grouped_bars(
            [{"label": e["label"], "values": [e["baseline_p95_ms"], e["load_p95_ms"]]} for e in perf["endpoints"]],
            ["Baseline", "Load"],
            x_label="p95 response time (ms)",
        )
    return out


def render(model, html_out=None):
    env = Environment(
        loader=FileSystemLoader(HERE),
        autoescape=select_autoescape(["html"]),  # response bodies contain < > &
        undefined=StrictUndefined,               # a missing key is an error, not a blank
        trim_blocks=True,
        lstrip_blocks=True,
    )
    env.filters["pct"] = pct
    env.filters["num"] = num
    html = env.get_template("template.html").render(m=model, charts=build_charts(model))
    if html_out:
        Path(html_out).parent.mkdir(parents=True, exist_ok=True)
        Path(html_out).write_text(html, encoding="utf-8")
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", required=True, help="report model JSON")
    parser.add_argument("--out", required=True, help="PDF to write")
    parser.add_argument("--html", help="also write the intermediate HTML (debugging)")
    args = parser.parse_args(argv)

    try:
        from weasyprint import CSS, HTML
    except ImportError:
        sys.exit("WeasyPrint is not installed: quality/.venv/bin/pip install -r quality/requirements.txt")

    model = json.loads(Path(args.data).read_text(encoding="utf-8"))
    html = render(model, args.html)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    HTML(string=html, base_url=str(HERE)).write_pdf(
        args.out, stylesheets=[CSS(filename=str(HERE / "style.css"))])
    print(f"Report written to {args.out}")


if __name__ == "__main__":
    main()
