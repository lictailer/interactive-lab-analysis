"""Python reference numbers for the linecut explorer checks (validate.md). Raw files are only read.

Usage (analysisenv):
    python py_reference.py RAW.json PC_NA_PER_V OUT.json [--hwp VALUE] [--campaign-shift-csv CSV] [--campaign-nc NC]

Writes OUT.json with: the extracted cubes (full precision), the alignment of pipeline.shift_curve, and harmonic fits
with XZtoolbox_v2.harmonics.fit (orders (0, 2, 4), (0, 1, 2, 4), (0, 2)) plus numpy least squares for the page's default
model D + C1 + L1 + L2 (not expressible as toolbox orders), on raw and aligned window means.
Optional campaign files (earlier runs' saved shift CSV / aligned .nc) are read for a third comparison.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
import XZtoolbox_v2 as xz

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pipeline as lq   # noqa: E402

CASES = [  # (gate index, cursor point, half width)
    (-1, 25, 2), (0, 20, 2), (20, 10, 3), (30, 30, 0), (-1, 5, 4)]
ORDERS = [(0, 2, 4), (0, 1, 2, 4), (0, 2)]


def nn(a):
    a = np.asarray(a, float)
    return np.where(np.isfinite(a), a, None).tolist()


def window_mean(cube, k, a, b):
    with np.errstate(invalid="ignore"):
        return np.nanmean(cube[k, :, a:b + 1], axis=1)


def fits(S, cube, tag):
    out = []
    keep = S["phi"] < 360 - 1e-9
    for k, p, hw in CASES:
        k = k % len(S["g"]); a, b = max(0, p - hw), min(cube.shape[2] - 1, p + hw)
        y = window_mean(cube, k, a, b)
        for orders in ORDERS:
            hf = xz.harmonics.fit(S["phi"][keep], y[keep], orders=orders)
            out.append(dict(view=tag, k=k, pix=p, hw=hw, model="toolbox", orders=list(orders), names=hf.names,
                            coef=hf.coef.tolist(), err=hf.err.tolist(), r2=float(hf.r2), rms=float(hf.rms)))
        X, names = xz.harmonics.design(S["phi"][keep], (0, 2, 4))
        cols = [names.index(n) for n in ("a0", "b2", "b4", "a4")]          # D, C1, L1, L2
        Xs, ys = X[:, cols], y[keep]
        ok = np.isfinite(ys)
        c, *_ = np.linalg.lstsq(Xs[ok], ys[ok], rcond=None)
        res = ys[ok] - Xs[ok] @ c; d = ok.sum() - len(cols)
        cov = np.linalg.inv(Xs[ok].T @ Xs[ok]) * (res @ res) / d
        out.append(dict(view=tag, k=k, pix=p, hw=hw, model="numpy D+C1+L1+L2", orders=None, names=["a0", "b2", "b4", "a4"],
                        coef=c.tolist(), err=np.sqrt(np.diag(cov)).tolist(),
                        r2=float(1 - (res @ res) / ((ys[ok] - ys[ok].mean()) ** 2).sum()), rms=float(np.sqrt(res @ res / d))))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("raw"); ap.add_argument("conv", type=float); ap.add_argument("out")
    ap.add_argument("--hwp", type=float, default=None)
    ap.add_argument("--campaign-shift-csv"); ap.add_argument("--campaign-nc")
    a = ap.parse_args()
    S = lq.load(a.raw, hwp=a.hwp, pc_nA_per_V=a.conv)
    sc = lq.shift_curve(S)
    al_pc = lq.shift_cube(S["pc"], sc["applied"])
    ref = dict(raw=str(a.raw), hwp=a.hwp, conv=a.conv, toolbox=xz.version_info(), g=S["g"].tolist(), g_all=S["g_all"].tolist(),
               phi=S["phi"].tolist(), pc=nn(S["pc"]), pcx=None if S["pc_x"] is None else nn(S["pc_x"]), r=nn(S["r"]),
               pcx_src=S["pc_x_src"], shift=dict(k0=sc["k0"], raw=sc["raw"].tolist(), applied=sc["applied"].tolist(), fringe=sc["fringe"].tolist()),
               aligned_pc=nn(al_pc), fits=fits(S, S["pc"], "raw") + fits(S, al_pc, "aligned"))
    if a.campaign_shift_csv:
        t = np.genfromtxt(a.campaign_shift_csv, delimiter=",", names=True)
        ref["campaign_shift"] = dict(file=a.campaign_shift_csv, phi=t["phi_deg"].tolist(), raw=t["shift_px_from_reflection_raw"].tolist(),
                                     applied=t["shift_px_applied"].tolist())
    if a.campaign_nc:
        import xarray as xr
        with xr.open_dataset(a.campaign_nc) as ds:
            ref["campaign_aligned_pc"] = dict(file=a.campaign_nc, pc=nn(ds["pc_nA"].values))
    Path(a.out).write_text(json.dumps(ref), encoding="utf-8")
    print(f"wrote {a.out}: {len(S['g'])} gate frames, shift frame index {sc['k0']}, {len(ref['fits'])} fits")


if __name__ == "__main__":
    main()
