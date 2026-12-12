"""Build one offline linecut explorer page (single HTML file) from a config JSON.

Usage (analysisenv):
    C:\\Users\\Taylo\\anaconda3\\envs\\analysisenv\\python.exe build.py CONFIG.json

CONFIG.json (paths may be relative to the config file):
{
  "page_id": "txt12_co2_linecut",            short id; also the autosave key prefix in the browser
  "title": "TXT12 CO2 photocurrent: linecut x QWP x gate explorer",
  "out": "outputs/deck/NN_linecut_explorer.html",   a NEW file; an existing file is not overwritten unless "overwrite": true
  "um_per_mV": 0.53230,                      galvo scale (one value for AO0 and AO1)
  "datasets": [ {"raw": "raw/0165_....json", "label": "...", "pc_nA_per_V": 1e5,
                 "hwp": null, "shift_frame_index": null, "contacts": ["2", "15"], "caveat": "..."} ],
  "geometry": { "photo": "...jpg", "transform": "..._microscope_transform.json",
                "contact_settings": "raw/contact_linecut_settings.json",
                "view_centre_V": null, "view_size_V": 0.2, "view_px": 800 }      optional
}
Raw files are opened read-only (pipeline.load). Each dataset is stored as raw cubes (6 significant digits) plus
the alignment shift computed by pipeline.shift_curve; the page applies the shift itself, so raw and aligned stay
consistent and an uploaded scan goes through the same steps (analysis.js + core/align.js).
"""
import base64
import hashlib
import io
import json
import re
import sys
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
import pipeline as lq            # noqa: E402
import XZtoolbox_v2 as xz        # noqa: E402

TEMPLATE_VERSION = "0.1.0"
CORE = ["zmeter.js", "fit.js", "align.js", "state.js", "export.js", "method.js"]
PLOTLY = REPO / "core" / "vendor" / "plotly-2.35.2.min.js"
WARN_MB = 100


def js_list(a):
    """6 significant digits, NaN -> null."""
    a = np.asarray(a, float)
    return np.where(np.isfinite(a), np.vectorize(lambda x: float(f"{x:.6g}"))(np.nan_to_num(a)), None).tolist()


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def dataset(e, base, um_per_mV):
    raw = (base / e["raw"]).resolve()
    S = lq.load(raw, hwp=e.get("hwp"), pc_nA_per_V=e["pc_nA_per_V"])
    sc = lq.shift_curve(S, e.get("shift_frame_index"))
    step = lq.line_step_um(S, um_per_mV)
    n = len(S["ao0"])
    sid = S["id"] + ("" if e.get("hwp") is None else f"_HWP{e['hwp']:g}")
    return {
        "id": sid, "label": e.get("label") or S["name"], "origin": "build",
        "source": {"file": raw.name, "path": str(raw), "bytes": raw.stat().st_size, "sha256": sha256(raw), "scan_name": S["name"],
                   "log_end": S["log_end"], "hwp": e.get("hwp"), "hwp_all": None if S["hwp_all"] is None else S["hwp_all"].tolist()},
        "gate": {"channel": S["gate"], "sym": S["sym"], "values": S["g"].tolist(), "all": S["g_all"].tolist(),
                 "missing": S["g_all"][~S["done"] & ~S["partial"]].tolist(), "partial": S["g_all"][S["partial"]].tolist()},
        "fixed": S["fixed"], "phi": S["phi"].tolist(), "ao0": S["ao0"].tolist(), "ao1": S["ao1"].tolist(),
        "um_per_mV": um_per_mV, "step_um": step, "pos_um": ((np.arange(n) - (n - 1) / 2) * step).tolist(),
        "conv": {"pc_nA_per_V": S["pc_nA_per_V"], "pc_getter": lq.PC_GETTER, "pcx_src": S["pc_x_src"],
                 "r_getter": lq.R_GETTER, "r_scale": lq.R_SCALE},
        "temp": None if S["temp"] is None else list(S["temp"]),
        "pc": js_list(S["pc"]), "pcx": None if S["pc_x"] is None else js_list(S["pc_x"]), "r": js_list(S["r"]),
        "shift": {"k0": sc["k0"], "frame_value": sc["frame"], "raw": sc["raw"].tolist(), "applied": sc["applied"].tolist(),
                  "fringe": sc["fringe"].tolist(), "fit": sc["fit"], "by": "build (pipeline.py, XZtoolbox_v2)",
                  "auto": e.get("shift_frame_index") is None,
                  "params": {"SMOOTH_SIGMA": lq.SMOOTH_SIGMA, "GRID_MIN": -6, "GRID_MAX": 6.0001, "GRID_STEP": 0.05,
                             "N_PASS": lq.N_PASS, "MIN_OVERLAP": lq.MIN_OVERLAP, "SHIFT_ORDERS": list(lq.SHIFT_ORDERS),
                             "FRINGE_SIGMA": lq.FRINGE_SIGMA, "FRINGE_PTS": list(lq.FRINGE_PTS)}},
        "contacts": e.get("contacts", []), "caveat": e.get("caveat", ""),
    }


def geometry(g, base, um_per_mV):
    """Photo resampled onto um axes around the view centre, contacts as the contact/linecut tool places them."""
    k_um = um_per_mV * 1000
    Mp = np.array(json.loads((base / g["transform"]).read_text())["matrix_px_to_AO"], float)
    px_to_ao = lambda p: Mp[:2, :2] @ np.asarray(p, float) + Mp[:2, 2]
    ao_to_px = lambda a: np.linalg.solve(Mp[:2, :2], np.asarray(a, float) - Mp[:2, 2])
    contacts, ring, ctr = [], None, None
    if g.get("contact_settings"):
        C = json.loads((base / g["contact_settings"]).read_text())["con"]
        ctr = px_to_ao(C["centrePx"])
        for i in range(C["n"]):
            ang = np.deg2rad(C["ang"] + (1 if C["ccw"] else -1) * i * 360 / C["n"])
            d = C["drags"][i] if i < len(C["drags"]) and C["drags"][i] else [0, 0]
            lab = C["labels"][i] if i < len(C["labels"]) and C["labels"][i] else str(i + 1)
            ao = px_to_ao(ao_to_px(ctr + C["radV"] * np.array([np.cos(ang), np.sin(ang)])) + np.asarray(d, float))
            contacts.append(dict(label=lab, ao=[float(ao[0]), float(ao[1])]))
        ring = dict(ao=[float(ctr[0]), float(ctr[1])], r_um=float(C["radV"] * k_um))
    cv = g.get("view_centre_V") or (None if ctr is None else [round(float(ctr[0]), 4), round(float(ctr[1]), 4)])
    if cv is None:
        raise ValueError("geometry: give view_centre_V or contact_settings")
    size, npx = g.get("view_size_V", 0.2), g.get("view_px", 800)
    img = np.asarray(Image.open(base / g["photo"]).convert("RGB"), float)
    h = size / 2
    gg = (np.arange(npx) + 0.5) / npx * size - h
    A0, A1 = np.meshgrid(cv[0] + gg, cv[1] - gg)
    Minv = np.linalg.inv(Mp[:2, :2])
    cols = Minv[0, 0] * (A0 - Mp[0, 2]) + Minv[0, 1] * (A1 - Mp[1, 2])
    rows = Minv[1, 0] * (A0 - Mp[0, 2]) + Minv[1, 1] * (A1 - Mp[1, 2])
    rgb = np.stack([map_coordinates(img[..., c], [rows, cols], order=1, cval=0) for c in range(3)], axis=-1)
    buf = io.BytesIO(); Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(buf, "JPEG", quality=88)
    R = float(h * k_um)
    return {"centre_V": list(cv), "half_um": R, "contacts": contacts, "ring": ring,
            "image": {"src": "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode(), "x0": -R, "x1": R, "y0": -R, "y1": R},
            "note": (f"x, y in µm from AO ({cv[0]}, {cv[1]}) V at {um_per_mV} µm/mV (one scale for AO0 and AO1). Photo {Path(g['photo']).name} "
                     f"placed with {Path(g['transform']).name}" + (f"; contacts from {Path(g['contact_settings']).name}" if g.get("contact_settings") else "") +
                     ". The line is the nominal AO0/AO1 grid (shift compensation moves the spot with the angle; not drawn).")}


def build(config_path):
    config_path = Path(config_path).resolve()
    cfg = json.loads(config_path.read_text(encoding="utf-8"))
    base = config_path.parent
    out = (base / cfg["out"]).resolve()
    if out.exists() and not cfg.get("overwrite"):
        raise FileExistsError(f"{out} exists; give a new name or set \"overwrite\": true")
    um = cfg.get("um_per_mV", 0.53230)
    built = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    data = {"page": {"id": cfg["page_id"], "title": cfg.get("title", "Linecut explorer"), "template": "linecut_explorer",
                     "template_version": TEMPLATE_VERSION, "build_id": f"{TEMPLATE_VERSION}-{built}", "built": built,
                     "toolbox": xz.version_info(), "build_script": str(Path(__file__).resolve()), "config": str(config_path)},
            "um_per_mV": um, "datasets": [dataset(e, base, um) for e in cfg["datasets"]],
            "geometry": geometry(cfg["geometry"], base, um) if cfg.get("geometry") else None,
            "defaults": cfg.get("defaults", {})}
    html = (HERE / "template.html").read_text(encoding="utf-8")
    def js(t):
        # "<!--" inside an inline script switches the HTML parser into a state where "</script>" no longer closes it;
        # "<\!--" means the same in JS strings, comments and regexes
        return t.replace("<!--", "<\\!--").replace("</script", "<\\/script")
    core = "\n".join(js((REPO / "core" / f).read_text(encoding="utf-8")) for f in CORE)
    parts = {"/*__CSS__*/": (REPO / "core" / "layout.css").read_text(encoding="utf-8"),
             "/*__PLOTLY__*/": js(PLOTLY.read_text(encoding="utf-8")),
             "/*__CORE__*/": core,
             "/*__ANALYSIS__*/": js((HERE / "analysis.js").read_text(encoding="utf-8")),
             "/*__APP__*/": js((HERE / "app.js").read_text(encoding="utf-8")),
             "__TITLE__": data["page"]["title"].replace("<", "&lt;"),
             "__DATA__": json.dumps(data, allow_nan=False).replace("<", "\\u003c")}
    for k in parts:
        assert html.count(k) == 1, k
    html = re.compile("|".join(map(re.escape, parts))).sub(lambda m: parts[m.group(0)], html)   # one pass: inserted text is never rescanned
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    mb = out.stat().st_size / 1e6
    print(f"wrote {out} ({mb:.2f} MB)" + (f"  WARNING: above {WARN_MB} MB" if mb > WARN_MB else ""))
    for d in data["datasets"]:
        s = d["shift"]
        print(f"  {d['id']}: {len(d['gate']['values'])} of {len(d['gate']['all'])} {d['gate']['sym']} complete; missing {d['gate']['missing']}, "
              f"partial {d['gate']['partial']}; shift frame {d['gate']['sym']} = {s['frame_value']:+.4f} (index {s['k0']}), "
              f"applied {min(s['applied']):+.3f}..{max(s['applied']):+.3f} points")
    return out


if __name__ == "__main__":
    build(sys.argv[1])
