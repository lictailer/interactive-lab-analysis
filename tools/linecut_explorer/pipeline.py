"""Python reference for the linecut explorer: load one linecut x angle x gate ZMeter scan and its alignment shift.

Copied (not imported) from the TXT12 CO2 campaign pipeline
D:\\Google Drive\\data_analysis\\analysis\\2026.11.08_TXT12_CO2_photocurrent\\pipelines\\linecut_qwp.py
(runs 17/18/22/23/32/36), with the campaign paths removed. Same numbers, same parameters.
The page's upload path (analysis.js + core/align.js) is checked against this file (tests/, validate.md).

Raw files are opened read-only. Only complete gate frames are kept; missing and partial ones are listed, never filled.

ADAPT HERE (adapt.md): the getter/setter names and units below must match analysis.js SPEC.
"""
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
import XZtoolbox_v2 as xz

PC_GETTER, R_GETTER, QWP, HWP = "sr860_0_Y", "sr860_1_R", "k10cr1_1_angle", "k10cr1_0_angle"
PCX_GETTER, PCTH_GETTER = "sr860_0_X", "sr860_0_Theta"
AO0, AO1 = "compensated_target_nidaq_AO0", "compensated_target_nidaq_AO1"
R_SCALE = 1e6                          # V -> uV
SYMBOLS = {"artificial_channel_n": "n", "artificial_channel_E": "E",
           "keithley24xx_tg_ramp_source_voltage": "Vtg", "keithley24xx_bg_ramp_source_voltage": "Vbg"}

SMOOTH_SIGMA = 2.0                     # points, smoothing of R/mean along the line before matching
SHIFT_GRID = np.arange(-6, 6.0001, 0.05)
N_PASS = 3
MIN_OVERLAP = 30
SHIFT_ORDERS = (0, 1, 2)               # harmonics of the angle kept in the applied shift
FRINGE_SIGMA, FRINGE_PTS = 3, (3, 45)  # fringe RMS = std of R/mean minus its 3-point smoothing, points 3-44


def load(raw, hwp=None, pc_nA_per_V=None):
    """Read one scan (read-only). Complete frames only. pc_nA_per_V must be given (not recorded in the file)."""
    if not pc_nA_per_V:
        raise ValueError("pc_nA_per_V is required: the PC conversion is not recorded in ZMeter files")
    raw = Path(raw)
    meta = json.loads(raw.read_text(encoding="utf-8"))
    levels = list(meta["levels"].values())
    gate = [s["channel"] for s in levels[-1]["setters"].values()]
    assert len(levels) in (3, 4) and len(gate) == 1, (len(levels), gate)
    gate = gate[0]
    fixed = {k: v for d in levels[-1].get("manual_set_before", []) for k, v in d.items()}
    hwp_all, ih = None, None
    scan = xz.zmeter.load(raw)
    if len(levels) == 4:
        hwp_all = np.asarray(scan.setter(HWP, level=2), float)
        assert hwp is not None, "4-level scan: give hwp"
        ih = int(np.flatnonzero(np.isclose(hwp_all, hwp))[0])
    else:
        assert hwp is None, hwp
    names = {g for lv in levels for g in lv.get("getters", [])}
    pc = scan.get(PC_GETTER, level=0) * pc_nA_per_V
    if PCX_GETTER in names:
        pc_x, pc_x_src = scan.get(PCX_GETTER, level=0) * pc_nA_per_V, PCX_GETTER
    elif PCTH_GETTER in names:
        with np.errstate(divide="ignore", invalid="ignore"):
            pc_x = pc / np.tan(np.deg2rad(scan.get(PCTH_GETTER, level=0)))
        pc_x, pc_x_src = np.where(np.isfinite(pc_x), pc_x, np.nan), f"{PC_GETTER} / tan({PCTH_GETTER})"
    else:
        pc_x, pc_x_src = None, None
    r = scan.get(R_GETTER, level=0) * R_SCALE
    temp = np.asarray(scan.get("four9_temperature"), float) if "four9_temperature" in names else np.array([np.nan])
    if ih is not None:
        pc, r = pc[:, ih], r[:, ih]
        pc_x = None if pc_x is None else pc_x[:, ih]
    phi = np.asarray(scan.setter(QWP, level=1), float)
    g = np.asarray(scan.setter(gate), float)
    ao0, ao1 = np.asarray(scan.setter(AO0, level=0), float), np.asarray(scan.setter(AO1, level=0), float)
    assert pc.shape == (len(g), len(phi), len(ao0)), pc.shape
    done = np.isfinite(pc).all(axis=(1, 2)) & np.isfinite(r).all(axis=(1, 2))
    partial = np.isfinite(pc).any(axis=(1, 2)) & ~done
    log = meta.get("scan_log", [])
    return dict(raw=raw, id=raw.name[:4], name=meta.get("name", ""), gate=gate, sym=SYMBOLS.get(gate, gate),
                fixed=fixed, g=g[done], g_all=g, done=done, partial=partial, pc=pc[done], r=r[done], phi=phi,
                pc_x=None if pc_x is None else pc_x[done], pc_x_src=pc_x_src, ao0=ao0, ao1=ao1,
                temp=(float(np.nanmin(temp)), float(np.nanmax(temp))) if np.isfinite(temp).any() else None,
                hwp=hwp, hwp_all=hwp_all, pc_nA_per_V=pc_nA_per_V,
                log_end=next((l for l in reversed(log) if "Scan finished" in l), ""))


def shift_profile(a, s):
    """aligned(x) = a(x + s), linear interpolation; outside the line -> NaN."""
    x = np.arange(len(a), dtype=float)
    return np.interp(x + s, x, a, left=np.nan, right=np.nan)


def find_shifts(prof):
    """Shift per row (angle) that best matches the mean profile; mean shift 0."""
    sh = np.zeros(len(prof))
    for _ in range(N_PASS):
        ref = np.nanmean([shift_profile(p, s) for p, s in zip(prof, sh)], axis=0)
        for i, p in enumerate(prof):
            best = (np.inf, 0.0)
            for s in SHIFT_GRID:
                q = shift_profile(p, s); m = np.isfinite(q) & np.isfinite(ref)
                if m.sum() >= MIN_OVERLAP:
                    best = min(best, (np.mean((q[m] - ref[m]) ** 2), s))
            sh[i] = best[1]
        sh -= sh.mean()
    return sh


def fringe_rms(r):
    rn = r / r.mean(axis=2, keepdims=True)
    a, b = FRINGE_PTS
    return np.array([np.std((x - gaussian_filter1d(x, FRINGE_SIGMA, axis=1, mode="nearest"))[:, a:b]) for x in rn])


def shift_curve(S, frame_index=None):
    """Shift vs angle from one frame (index; None = weakest fringes), smoothed with harmonics SHIFT_ORDERS."""
    fr = fringe_rms(S["r"])
    k0 = int(np.argmin(fr)) if frame_index is None else int(frame_index)
    rn = S["r"][k0] / S["r"][k0].mean(axis=1, keepdims=True)
    raw = find_shifts(gaussian_filter1d(rn, SMOOTH_SIGMA, axis=1, mode="nearest"))
    hs = xz.harmonics.fit(S["phi"], raw, orders=SHIFT_ORDERS)
    applied = xz.harmonics.design(S["phi"], SHIFT_ORDERS)[0] @ hs.coef
    return dict(k0=k0, frame=float(S["g"][k0]), fringe=fr, raw=raw, applied=applied,
                fit=dict(coef=dict(zip(hs.names, hs.coef.tolist())), err=dict(zip(hs.names, hs.err.tolist())), r2=float(hs.r2)))


def shift_cube(cube, shift):
    """cube[gate, angle, point] with every frame shifted by the same curve shift[angle]."""
    return np.array([[shift_profile(cube[k, i], shift[i]) for i in range(cube.shape[1])] for k in range(cube.shape[0])])


def line_step_um(S, um_per_mV):
    return float(np.hypot(S["ao0"][-1] - S["ao0"][0], S["ao1"][-1] - S["ao1"][0]) * um_per_mV * 1000 / (len(S["ao0"]) - 1))
