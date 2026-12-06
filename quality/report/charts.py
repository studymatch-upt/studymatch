"""Small SVG chart helpers for the quality report.

Pure functions: data in, an SVG string out. No plotting library, so WeasyPrint
renders them as vector graphics and nothing extra has to be installed.

Design rules (kept on purpose, see the review checklist in docs/quality):
  - one y-axis per chart, never two scales;
  - series colour follows the entity: baseline is always SERIES[0], load SERIES[1];
  - labels and legends use the text colours, never the series colour;
  - thin marks (2px lines, 4px rounded bar ends), recessive grid.
"""

from html import escape
import math

INK = "#191919"
INK_2 = "#5f5f5f"
GRID = "#e6e6e6"
AXIS = "#bdbdbd"
TRACK = "#ececec"
WARMUP = "#f3f3f3"
SERIES = ["#257de0", "#f47230"]  # 1 blue (baseline), 2 orange (load)
FONT = "Inter, 'DejaVu Sans', 'Liberation Sans', sans-serif"


def _nice_step(max_value, ticks=5):
    if max_value <= 0:
        return 1
    raw = max_value / ticks
    magnitude = 10 ** math.floor(math.log10(raw))
    for m in (1, 2, 2.5, 5, 10):
        if m * magnitude >= raw:
            return m * magnitude
    return 10 * magnitude


def _fmt(value):
    return f"{value:g}"


def _legend(items, x, y):
    """items: list of (label, colour). A short line swatch + label in text ink."""
    parts = []
    for label, colour in items:
        parts.append(
            f'<line x1="{x}" y1="{y}" x2="{x + 14}" y2="{y}" stroke="{colour}" '
            f'stroke-width="2.5" stroke-linecap="round"/>'
            f'<text x="{x + 19}" y="{y + 3.5}" font-size="9.5" fill="{INK}">{escape(label)}</text>'
        )
        x += 24 + 6.2 * len(label) + 14
    return "".join(parts)


def line_chart(series, interval_s, y_label, shaded_until_s=None, shaded_label=None,
               width=660, height=230):
    """series: list of dicts {name, values}; values[i] is the value of window i
    (each window `interval_s` long, x = end of the window in seconds)."""
    left, right, top, bottom = 46, 78, 30, 34
    plot_w = width - left - right
    plot_h = height - top - bottom

    max_points = max(len(s["values"]) for s in series)
    x_max = max(max_points * interval_s, 1)
    y_peak = max((v for s in series for v in s["values"] if v is not None), default=1)
    step = _nice_step(y_peak)
    y_max = step * math.ceil(y_peak / step)

    def px(t):
        return left + plot_w * t / x_max

    def py(v):
        return top + plot_h - plot_h * v / y_max

    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
           f'width="100%" font-family="{FONT}" role="img">']

    if shaded_until_s:
        out.append(f'<rect x="{left}" y="{top}" width="{px(shaded_until_s) - left:.1f}" '
                   f'height="{plot_h}" fill="{WARMUP}"/>')
        if shaded_label:
            out.append(f'<text x="{left + 4}" y="{top + 11}" font-size="8.5" '
                       f'fill="{INK_2}">{escape(shaded_label)}</text>')

    value = 0
    while value <= y_max + 1e-9:
        y = py(value)
        out.append(f'<line x1="{left}" y1="{y:.1f}" x2="{left + plot_w}" y2="{y:.1f}" '
                   f'stroke="{GRID if value else AXIS}" stroke-width="1"/>')
        out.append(f'<text x="{left - 6}" y="{y + 3:.1f}" font-size="8.5" fill="{INK_2}" '
                   f'text-anchor="end">{_fmt(value)}</text>')
        value += step

    x_step = _nice_step(x_max, ticks=7)
    t = 0
    while t <= x_max + 1e-9:
        x = px(t)
        out.append(f'<line x1="{x:.1f}" y1="{top + plot_h}" x2="{x:.1f}" y2="{top + plot_h + 4}" '
                   f'stroke="{AXIS}"/>')
        out.append(f'<text x="{x:.1f}" y="{top + plot_h + 15}" font-size="8.5" fill="{INK_2}" '
                   f'text-anchor="middle">{_fmt(t)}</text>')
        t += x_step
    out.append(f'<text x="{left + plot_w / 2}" y="{height - 3}" font-size="8.5" fill="{INK_2}" '
               f'text-anchor="middle">elapsed time (s)</text>')
    out.append(f'<text x="{left}" y="{top - 9}" font-size="8.5" fill="{INK_2}">{escape(y_label)}</text>')

    for i, s in enumerate(series):
        colour = SERIES[i]
        # a None value (window without requests) breaks the line into segments
        segments, current = [], []
        for j, v in enumerate(s["values"]):
            if v is None:
                if current:
                    segments.append(current)
                current = []
            else:
                current.append((px((j + 1) * interval_s), py(v)))
        if current:
            segments.append(current)
        for seg in segments:
            if len(seg) == 1:
                out.append(f'<circle cx="{seg[0][0]:.1f}" cy="{seg[0][1]:.1f}" r="1.5" fill="{colour}"/>')
                continue
            points = " ".join(f"{x:.1f},{y:.1f}" for x, y in seg)
            out.append(f'<polyline points="{points}" fill="none" stroke="{colour}" '
                       f'stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>')
        if not segments:
            continue
        last_x, last_y = segments[-1][-1]
        out.append(f'<circle cx="{last_x:.1f}" cy="{last_y:.1f}" r="3.2" fill="{colour}" '
                   f'stroke="#fff" stroke-width="1.5"/>')
        out.append(f'<text x="{last_x + 7:.1f}" y="{last_y + 3:.1f}" font-size="9" '
                   f'fill="{INK}">{escape(s["name"])}</text>')

    out.append(_legend([(s["name"], SERIES[i]) for i, s in enumerate(series)],
                       width - right - 150, 11))
    out.append("</svg>")
    return "".join(out)


def _bar(x, y, w, h, colour, r=3):
    """Horizontal bar: square at the baseline (left), rounded data end (right)."""
    if w <= 0:
        return ""
    r = min(r, w, h / 2)
    return (f'<path d="M{x:.1f},{y:.1f} H{x + w - r:.1f} Q{x + w:.1f},{y:.1f} {x + w:.1f},{y + r:.1f} '
            f'V{y + h - r:.1f} Q{x + w:.1f},{y + h:.1f} {x + w - r:.1f},{y + h:.1f} H{x:.1f} Z" '
            f'fill="{colour}"/>')


def grouped_bars(rows, series_names, x_label, width=660, label_w=210):
    """rows: list of {label, values: [v_series0, v_series1]} -> horizontal grouped bars."""
    bar_h, gap, group_gap = 8, 2, 11
    top, bottom, right = 30, 34, 24
    group_h = len(series_names) * bar_h + (len(series_names) - 1) * gap
    height = top + bottom + len(rows) * group_h + (len(rows) - 1) * group_gap
    plot_w = width - label_w - right
    peak = max(max(r["values"]) for r in rows)
    step = _nice_step(peak)
    x_max = step * math.ceil(peak / step)

    def px(v):
        return label_w + plot_w * v / x_max

    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
           f'width="100%" font-family="{FONT}" role="img">']
    plot_bottom = height - bottom
    v = 0
    while v <= x_max + 1e-9:
        x = px(v)
        out.append(f'<line x1="{x:.1f}" y1="{top - 4}" x2="{x:.1f}" y2="{plot_bottom}" '
                   f'stroke="{GRID if v else AXIS}"/>')
        out.append(f'<text x="{x:.1f}" y="{plot_bottom + 13}" font-size="8.5" fill="{INK_2}" '
                   f'text-anchor="middle">{_fmt(v)}</text>')
        v += step
    out.append(f'<text x="{label_w + plot_w / 2}" y="{height - 4}" font-size="8.5" fill="{INK_2}" '
               f'text-anchor="middle">{escape(x_label)}</text>')

    y = top
    for row in rows:
        out.append(f'<text x="{label_w - 8}" y="{y + group_h / 2 + 3:.1f}" font-size="8.5" '
                   f'fill="{INK}" text-anchor="end">{escape(row["label"])}</text>')
        for i, value in enumerate(row["values"]):
            out.append(_bar(label_w, y + i * (bar_h + gap), px(value) - label_w, bar_h, SERIES[i]))
        y += group_h + group_gap

    out.append(_legend([(n, SERIES[i]) for i, n in enumerate(series_names)], label_w, 11))
    out.append("</svg>")
    return "".join(out)


def meter(ratio, threshold=None, width=150, height=10):
    """A thin progress meter for a coverage ratio, with a tick at the threshold."""
    ratio = max(0.0, min(1.0, ratio))
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height + 4}" '
           f'width="{width}" height="{height + 4}">',
           f'<rect x="0" y="2" width="{width}" height="{height}" rx="{height / 2}" fill="{TRACK}"/>',
           _bar(0, 2, width * ratio, height, SERIES[0], r=height / 2)]
    if threshold is not None:
        x = width * threshold
        out.append(f'<line x1="{x:.1f}" y1="0" x2="{x:.1f}" y2="{height + 4}" '
                   f'stroke="{INK}" stroke-width="1.5"/>')
    out.append("</svg>")
    return "".join(out)
