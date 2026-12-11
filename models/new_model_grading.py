#!/usr/bin/env python3
"""Standalone competition grading script (Python port of
model_evaluation_grading.R).

Scores student MI-probability submissions against hidden test labels,
reports calibration metrics, and draws a calibration plot with a hanging
histogram of the predicted probabilities.

Usage:
    python3 model_evaluation_grading.py SUBMISSION.csv KEY.csv [output.png]

Submission columns: encounter_num, predicted_probability
Key columns:        encounter_num, label

Omit the output path to skip writing an image. An existing file is
overwritten. The image is a 1200x1200 @ 150 dpi PNG (like the R original)
when matplotlib is importable; otherwise it falls back to SVG with a
warning on stderr.

Metrics follow rms::val.prob(p, y, pl = FALSE) exactly:
    C (ROC)    concordance index / AUC (ties count 1/2), computed on
               predictions strictly between 0 and 1
    R2         Nagelkerke R2 of the predictions as given (logistic model
               on logit(p) with intercept 0 and slope 1 held fixed)
    Intercept  intercept of the logistic recalibration  y ~ logit(p)
    Slope      slope of the logistic recalibration      y ~ logit(p)
    Emax       max  |p - lowess(p, y, iter = 0)| at the observed p
    Eavg       mean |p - lowess(p, y, iter = 0)| at the observed p
               (Emax/Eavg are on the probability scale; the smooth is
               evaluated with approx(..., ties = mean) as val.prob does)

As in val.prob, predictions of exactly 0 or 1 (infinite logit) are left
out of the logistic statistics (C, R2, Intercept, Slope) with a warning,
but kept for Emax/Eavg. lowess() is a line-by-line port of R's C routine
clowess (span 2/3, iter = 0, delta = 1% of the range of p).

Standard library only; the PNG plot needs matplotlib (optional, with an
SVG fallback).
"""

import bisect
import csv
import math
import sys

SUBMISSION_COLUMNS = ("encounter_num", "predicted_probability")
KEY_COLUMNS = ("encounter_num", "label")

METRIC_NAMES = ("C (ROC)", "R2", "Intercept", "Slope", "Emax", "Eavg")


def fail(msg):
    print(msg, file=sys.stderr)
    sys.exit(1)


# ---------------------------------------------------------------------------
# Read and check the submission and private label key
# ---------------------------------------------------------------------------

def read_input(path, columns):
    """Read a two-column CSV and check IDs.

    Returns a list of (encounter_num, value_string) pairs in file order.
    """
    try:
        with open(path, newline="", encoding="utf-8-sig") as f:
            rows = [r for r in csv.reader(f) if r]
    except OSError as exc:
        fail(f"{path}: {exc}")

    expected = f"{path}: expected a nonempty CSV with columns {', '.join(columns)}"
    if not rows or len(rows) < 2:
        fail(expected)

    header = rows[0]
    if sorted(header) != sorted(columns) or len(header) != 2:
        fail(expected)

    i_id = header.index(columns[0])
    i_val = header.index(columns[1])
    pairs = []
    for r in rows[1:]:
        if len(r) != 2:
            fail(expected)
        pairs.append((r[i_id], r[i_val]))

    ids = [p[0] for p in pairs]
    if any(not i.strip() for i in ids) or len(set(ids)) != len(ids):
        fail(f"{path}: encounter IDs must be nonblank and unique.")
    return pairs


def parse_probability(s):
    try:
        return float(s)
    except ValueError:
        return None


def parse_label(s):
    try:
        return float(s)
    except ValueError:
        return None


# ---------------------------------------------------------------------------
# Numerics (pure Python)
# ---------------------------------------------------------------------------

def solve_linear(A, b):
    """Solve A x = b by Gaussian elimination with partial pivoting."""
    n = len(b)
    M = [list(row) + [b[i]] for i, row in enumerate(A)]
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(M[r][col]))
        if abs(M[piv][col]) < 1e-15:
            raise ValueError("singular system in solve_linear")
        if piv != col:
            M[col], M[piv] = M[piv], M[col]
        for r in range(col + 1, n):
            factor = M[r][col] / M[col][col]
            if factor == 0.0:
                continue
            for c in range(col, n + 1):
                M[r][c] -= factor * M[col][c]
    x = [0.0] * n
    for r in range(n - 1, -1, -1):
        s = M[r][n] - sum(M[r][c] * x[c] for c in range(r + 1, n))
        x[r] = s / M[r][r]
    return x


def expit(u):
    if u >= 0:
        return 1.0 / (1.0 + math.exp(-u))
    e = math.exp(u)
    return e / (1.0 + e)


def logit(p):
    p = min(max(p, 1e-12), 1.0 - 1e-12)
    return math.log(p / (1.0 - p))


def auc(p, y):
    """Mann-Whitney AUC with average ranks for ties (Harrell's C)."""
    order = sorted(range(len(p)), key=lambda i: p[i])
    ranks = [0.0] * len(p)
    i = 0
    n = len(p)
    while i < n:
        j = i
        while j + 1 < n and p[order[j + 1]] == p[order[i]]:
            j += 1
        avg_rank = (i + j) / 2.0 + 1.0
        for k in range(i, j + 1):
            ranks[order[k]] = avg_rank
        i = j + 1
    n1 = sum(y)
    n0 = n - n1
    r1 = sum(ranks[i] for i in range(n) if y[i] == 1)
    return (r1 - n1 * (n1 + 1) / 2.0) / (n0 * n1)


def logistic_irls(B, y, max_iter=200, tol=1e-12):
    """Fit y ~ B beta by Fisher scoring (IRLS); returns (beta, mu).

    Each step solves  (X'WX) beta = (X'WX) beta_old + X'(y - mu)
    with W_ii = mu_i (1 - mu_i) (the expected information of the logistic
    model), so the fixed point is the maximum-likelihood estimate.
    """
    n, k = len(y), len(B[0])
    beta = [0.0] * k
    for _ in range(max_iter):
        eta = [sum(B[i][j] * beta[j] for j in range(k)) for i in range(n)]
        mu = [expit(e) for e in eta]
        XtW = [[0.0] * k for _ in range(k)]
        rhs = [0.0] * k
        for i in range(n):
            m = mu[i]
            w = m * (1.0 - m)
            if w <= 0.0:
                continue
            Bi = B[i]
            for a in range(k):
                wia = w * Bi[a]
                rhs[a] += wia * eta[i] + Bi[a] * (y[i] - m)
                for b in range(k):
                    XtW[a][b] += wia * Bi[b]
        new_beta = solve_linear(XtW, rhs)
        if max(abs(nb - ob) for nb, ob in zip(new_beta, beta)) < tol:
            beta = new_beta
            break
        beta = new_beta
    eta = [sum(B[i][j] * beta[j] for j in range(k)) for i in range(n)]
    return beta, [expit(e) for e in eta]


def binom_deviance(y, mu):
    ll = 0.0
    for yi, m in zip(y, mu):
        m = min(max(m, 1e-15), 1.0 - 1e-15)
        ll += yi * math.log(m) + (1.0 - yi) * math.log(1.0 - m)
    return -2.0 * ll


# ---------------------------------------------------------------------------
# LOWESS: port of R's lowess(x, y, f = 2/3, iter = 0) (C routine clowess)
# ---------------------------------------------------------------------------

def _lowest(x, y, n, xs, nleft, nright):
    """R's lowest(): local weighted linear fit at xs (1-based x, y).

    Returns the fitted value, or None if all weights are zero.
    """
    rng = x[n] - x[1]
    h = max(xs - x[nleft], x[nright] - xs)
    h9 = 0.999 * h
    h1 = 0.001 * h
    w = {}
    a = 0.0
    j = nleft
    while j <= n:
        r = abs(x[j] - xs)
        if r <= h9:
            if r <= h1:
                wj = 1.0
            else:
                t = 1.0 - (r / h) ** 3
                wj = t * t * t
            w[j] = wj
            a += wj
        elif x[j] > xs:
            break
        else:
            w[j] = 0.0
        j += 1
    nrt = j - 1
    if a <= 0.0:
        return None
    for j in range(nleft, nrt + 1):
        w[j] = w.get(j, 0.0) / a
    if h > 0.0:
        a = 0.0
        for j in range(nleft, nrt + 1):
            a += w[j] * x[j]
        b = xs - a
        c = 0.0
        for j in range(nleft, nrt + 1):
            c += w[j] * (x[j] - a) * (x[j] - a)
        if math.sqrt(c) > 0.001 * rng:
            b /= c
            for j in range(nleft, nrt + 1):
                w[j] *= (b * (x[j] - a) + 1.0)
    return sum(w[j] * y[j] for j in range(nleft, nrt + 1))


def lowess(p, y, f=2.0 / 3.0):
    """R's lowess(p, y, f, iter = 0): returns (sorted x list, fitted list)."""
    order = sorted(range(len(p)), key=lambda i: p[i])   # stable, like order()
    xs0 = [p[i] for i in order]
    ys0 = [y[i] for i in order]
    n = len(xs0)
    if n < 2:
        return xs0, list(ys0)
    delta = 0.01 * (xs0[-1] - xs0[0])
    x = [0.0] + xs0                     # 1-based, as in the C code
    yy = [0.0] + ys0
    fit = [0.0] * (n + 1)
    ns = max(2, min(n, int(f * n + 1e-7)))
    nleft, nright, last, i = 1, ns, 0, 1
    while True:
        if nright < n:
            d1 = x[i] - x[nleft]
            d2 = x[nright + 1] - x[i]
            if d1 > d2:
                nleft += 1
                nright += 1
                continue
        v = _lowest(x, yy, n, x[i], nleft, nright)
        fit[i] = yy[i] if v is None else v
        if last < i - 1:
            denom = x[i] - x[last]
            for j in range(last + 1, i):
                alpha = (x[j] - x[last]) / denom
                fit[j] = alpha * fit[i] + (1.0 - alpha) * fit[last]
        last = i
        cut = x[last] + delta
        i = last + 1
        while i <= n:
            if x[i] > cut:
                break
            if x[i] == x[last]:
                fit[i] = fit[last]
                last = i
            i += 1
        i = max(last + 1, i - 1)
        if last >= n:
            break
    return xs0, fit[1:]


def approx_ties_mean(xs, fs, xout):
    """R's approx(list(x = xs, y = fs), xout = xout, ties = mean)$y."""
    ux, uy = [], []
    k = 0
    n = len(xs)
    while k < n:
        j = k
        s = 0.0
        while j < n and xs[j] == xs[k]:
            s += fs[j]
            j += 1
        ux.append(xs[k])
        uy.append(s / (j - k))
        k = j
    out = []
    for v in xout:
        i = bisect.bisect_left(ux, v)
        if i < len(ux) and ux[i] == v:
            out.append(uy[i])
        elif i == 0 or i == len(ux):
            out.append(float("nan"))     # outside range (cannot happen here)
        else:
            x0, x1 = ux[i - 1], ux[i]
            out.append(uy[i - 1] + (uy[i] - uy[i - 1]) * (v - x0) / (x1 - x0))
    return out


def lowess_curve(p, y):
    """Points of the smoothed calibration curve, sorted by p (for plotting)."""
    xs, fs = lowess(p, y)
    return list(zip(xs, fs))


# ---------------------------------------------------------------------------
# Statistics (no plotting here)
# ---------------------------------------------------------------------------

def compute_metrics(p, y):
    """The six grading metrics, as rms::val.prob(p, y, pl = FALSE) defines them."""
    metrics = {name: None for name in METRIC_NAMES}

    # Logistic statistics use only predictions with a finite logit.
    keep = [i for i, v in enumerate(p) if 0.0 < v < 1.0]
    dropped = len(p) - len(keep)
    if dropped:
        print(f"warning: {dropped} observations deleted from logistic "
              f"calibration due to probs. of 0 or 1", file=sys.stderr)
    pl = [p[i] for i in keep]
    yl = [y[i] for i in keep]
    n = len(yl)

    try:
        metrics["C (ROC)"] = auc(pl, yl)
    except ZeroDivisionError:
        pass

    try:
        lp = [math.log(v / (1.0 - v)) for v in pl]
        ybar = sum(yl) / n
        if ybar in (0.0, 1.0):
            raise ValueError("only one outcome class among usable predictions")
        dev_null = binom_deviance(yl, [ybar] * n)
        dev_fixed = binom_deviance(yl, pl)
        model_lr = dev_null - dev_fixed
        metrics["R2"] = ((1.0 - math.exp(-model_lr / n))
                         / (1.0 - math.exp(-dev_null / n)))
        beta, _ = logistic_irls([[1.0, u] for u in lp], yl)
        metrics["Intercept"], metrics["Slope"] = beta[0], beta[1]
    except Exception as exc:  # mirror val.prob failing -> "not computed"
        print(f"warning: logistic calibration failed: {exc}", file=sys.stderr)

    try:
        xs, fs = lowess(p, y)
        cal_smooth = approx_ties_mean(xs, fs, p)
        er = [abs(a - b) for a, b in zip(p, cal_smooth)]
        metrics["Emax"] = max(er)
        metrics["Eavg"] = sum(er) / len(er)
    except Exception as exc:
        print(f"warning: smoothed calibration failed: {exc}", file=sys.stderr)
    return metrics



def fmt_metric(v):
    return f"{v:.3f}" if v is not None else "not computed"


# ---------------------------------------------------------------------------
# Calibration plot (PNG via matplotlib; falls back to SVG when unavailable)
# ---------------------------------------------------------------------------

def write_svg(path, p, y, metrics):
    W = H = 1200
    ml, mr, mt, mb = 100, 40, 40, 90
    pw = W - ml - mr
    ph = H - mt - mb

    def X(v):
        return ml + v * pw

    def Y(v):
        return mt + (1.0 - v) * ph

    ticks = [i / 10.0 for i in range(11)]
    el = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" '
          f'viewBox="0 0 {W} {H}" font-family="DejaVu Sans, Liberation Sans, '
          f'Arial, sans-serif">']
    el.append(f'<rect x="0" y="0" width="{W}" height="{H}" fill="white"/>')

    # Major grid lines every 0.1 (faint)
    for t in ticks:
        el.append(f'<line x1="{X(t):.1f}" y1="{Y(0):.1f}" x2="{X(t):.1f}" '
                  f'y2="{Y(1):.1f}" stroke="#e8e8e8" stroke-width="0.8"/>')
        el.append(f'<line x1="{X(0):.1f}" y1="{Y(t):.1f}" x2="{X(1):.1f}" '
                  f'y2="{Y(t):.1f}" stroke="#e8e8e8" stroke-width="0.8"/>')

    # Perfect-calibration reference line
    el.append(f'<line x1="{X(0):.1f}" y1="{Y(0):.1f}" x2="{X(1):.1f}" '
              f'y2="{Y(1):.1f}" stroke="#999999" stroke-width="1.2" '
              f'stroke-dasharray="8,6"/>')

    # High-resolution histogram hanging flush from the top axis (300 bins)
    n_bins = 300
    counts = [0] * n_bins
    for v in p:
        counts[min(int(v * n_bins), n_bins - 1)] += 1
    maxc = max(counts)
    for b, c in enumerate(counts):
        if c == 0:
            continue
        mid = (b + 0.5) / n_bins
        hgt = 0.20 * c / maxc
        el.append(f'<line x1="{X(mid):.1f}" y1="{Y(1):.1f}" x2="{X(mid):.1f}" '
                  f'y2="{Y(1.0 - hgt):.1f}" stroke="#666666" stroke-width="1.5"/>')

    # Smoothed calibration curve (same smoother eval.R's plot uses);
    # clipped to the plot window exactly like R clips the lines() call.
    el.append(f'<clipPath id="plotbox"><rect x="{X(0):.1f}" y="{Y(1):.1f}" '
              f'width="{pw:.1f}" height="{ph:.1f}"/></clipPath>')
    curve = lowess_curve(p, y)
    pts = " ".join(f"{X(x):.1f},{Y(c):.1f}" for x, c in curve)
    el.append(f'<g clip-path="url(#plotbox)"><polyline points="{pts}" '
              f'fill="none" stroke="black" stroke-width="2"/></g>')

    # Frame and axes with ticks every 0.1
    el.append(f'<rect x="{X(0):.1f}" y="{Y(1):.1f}" width="{pw:.1f}" '
              f'height="{ph:.1f}" fill="none" stroke="black" stroke-width="1"/>')
    for t in ticks:
        el.append(f'<line x1="{X(t):.1f}" y1="{Y(0):.1f}" x2="{X(t):.1f}" '
                  f'y2="{Y(0) + 8:.1f}" stroke="black"/>')
        el.append(f'<text x="{X(t):.1f}" y="{Y(0) + 26:.1f}" font-size="17" '
                  f'text-anchor="middle">{t:.1f}</text>')
        el.append(f'<line x1="{X(0) - 8:.1f}" y1="{Y(t):.1f}" x2="{X(0):.1f}" '
                  f'y2="{Y(t):.1f}" stroke="black"/>')
        el.append(f'<text x="{X(0) - 14:.1f}" y="{Y(t) + 6:.1f}" font-size="17" '
                  f'text-anchor="end">{t:.1f}</text>')

    # Axis labels
    el.append(f'<text x="{X(0.5):.1f}" y="{H - 20}" font-size="21" '
              f'text-anchor="middle">Predicted Probability</text>')
    ylab_y = Y(0.5)
    el.append(f'<text x="24" y="{ylab_y:.1f}" font-size="21" '
              f'text-anchor="middle" transform="rotate(-90 24 {ylab_y:.1f})">'
              f'Actual Probability</text>')

    # Calibration metric annotations (legend, bottomright, white background)
    lines = [f"{name} = {fmt_metric(metrics[name])}" for name in METRIC_NAMES]
    lh = 26
    box_w = max(len(s) for s in lines) * 11 + 28
    box_h = lh * len(lines) + 16
    inset = 0.015 * min(pw, ph)
    lx = X(1) - inset - box_w
    ly = Y(0) - inset - box_h
    el.append(f'<rect x="{lx:.1f}" y="{ly:.1f}" width="{box_w:.1f}" '
              f'height="{box_h:.1f}" fill="white"/>')
    for i, s in enumerate(lines):
        el.append(f'<text x="{lx + 14:.1f}" y="{ly + 14 + lh * (i + 1) - 8:.1f}" '
                  f'font-size="18" font-family="DejaVu Sans Mono, monospace">'
                  f'{s.replace("&", "&amp;").replace("<", "&lt;")}</text>')

    el.append("</svg>")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(el) + "\n")


def write_png(path, p, y, metrics):
    """1200x1200 @ 150 dpi PNG, reproducing the R plot layout."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.collections import LineCollection
    from matplotlib.lines import Line2D
    from matplotlib.ticker import FormatStrFormatter, MultipleLocator

    fig, ax = plt.subplots(figsize=(8.0, 8.0), dpi=150)
    fig.subplots_adjust(left=0.09, right=0.96, top=0.92, bottom=0.11)
    ax.set_xlim(0.0, 1.0)
    ax.set_ylim(0.0, 1.0)

    # Major grid lines every 0.1 (faint)
    ax.xaxis.set_major_locator(MultipleLocator(0.1))
    ax.yaxis.set_major_locator(MultipleLocator(0.1))
    ax.xaxis.set_major_formatter(FormatStrFormatter("%.1f"))
    ax.yaxis.set_major_formatter(FormatStrFormatter("%.1f"))
    ax.tick_params(axis="both", which="major", labelsize=8.4)
    ax.grid(True, which="major", color=(0.92, 0.92, 0.92), linewidth=0.8)

    # Perfect-calibration reference line
    ax.plot([0.0, 1.0], [0.0, 1.0], color=(0.60, 0.60, 0.60),
            linestyle="dashed", linewidth=1.0, zorder=2)

    # Smoothed calibration curve (same smoother the R plot uses)
    curve = lowess_curve(p, y)
    ax.plot([x for x, _ in curve], [c for _, c in curve],
            color="black", linewidth=2.0, zorder=3)

    # High-resolution histogram hanging flush from the top axis (300 bins);
    # tallest bar occupies 20% of the plot height
    n_bins = 300
    counts = [0] * n_bins
    for v in p:
        counts[min(int(v * n_bins), n_bins - 1)] += 1
    maxc = max(counts)
    segs = [(((b + 0.5) / n_bins, 1.0),
             ((b + 0.5) / n_bins, 1.0 - 0.20 * c / maxc))
            for b, c in enumerate(counts) if c]
    ax.add_collection(LineCollection(segs, colors=(0.40, 0.40, 0.40),
                                     linewidths=1.5, zorder=4))

    ax.set_xlabel("Predicted Probability", fontsize=10.2)
    ax.set_ylabel("Actual Probability", fontsize=10.2)

    # Calibration metric annotations (legend, bottomright, white background)
    labels = [f"{name} = {fmt_metric(metrics[name])}" for name in METRIC_NAMES]
    handles = [Line2D([], [], marker="none", linestyle="none")
               for _ in labels]
    ax.legend(handles, labels, loc="lower right",
              bbox_to_anchor=(1.0 - 0.015, 0.015),
              facecolor="white", edgecolor="none", framealpha=1.0,
              fontsize=9.0)

    fig.savefig(path, dpi=150)
    plt.close(fig)


def write_plot(path, p, y, metrics):
    try:
        import matplotlib  # noqa: F401
    except ImportError:
        print("warning: matplotlib not importable; writing SVG instead of "
              "a PNG (put a matplotlib on PYTHONPATH for PNG output)",
              file=sys.stderr)
        write_svg(path, p, y, metrics)
        return
    write_png(path, p, y, metrics)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def load_pair(sub_path, key_path):
    """Read and validate both inputs; return (p, y) aligned in submission order."""
    submissions = read_input(sub_path, SUBMISSION_COLUMNS)
    key = read_input(key_path, KEY_COLUMNS)

    key_set = set(k[0] for k in key)
    sub_set = set(s[0] for s in submissions)
    missing = key_set - sub_set
    extra = sub_set - key_set
    if missing or extra:
        fail(f"Submission IDs do not match the key: {len(missing)} missing, "
             f"{len(extra)} unexpected.")

    # Align labels by ID (in submission order)
    labels = dict(key)
    p, y = [], []
    for id_, prob_s in submissions:
        v = parse_probability(prob_s)
        if v is None or not math.isfinite(v) or not (0.0 <= v <= 1.0):
            fail("Predicted probabilities must be finite numbers from 0 to 1.")
        p.append(v)
        lab = parse_label(labels[id_])
        if lab is None or lab not in (0.0, 1.0):
            fail("Labels must be 0 or 1, with both classes represented.")
        y.append(lab)
    if len(set(y)) != 2:
        fail("Labels must be 0 or 1, with both classes represented.")
    return p, y


def main(argv):
    if len(argv) not in (2, 3) or any(not a for a in argv):
        fail("Provide SUBMISSION.csv KEY.csv and optionally an output PNG path.")
    out_path = argv[2] if len(argv) == 3 else None
    p, y = load_pair(argv[0], argv[1])

    metrics = compute_metrics(p, y)
    for name in METRIC_NAMES:
        print(f"{name} = {fmt_metric(metrics[name])}")

    if out_path:
        write_plot(out_path, p, y, metrics)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))