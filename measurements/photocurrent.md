# Photocurrent (CO2 and 633 nm, TXT12 campaigns): conventions

Source: TXT12 CO2 campaign `analysis\2026.11.08_TXT12_CO2_photocurrent` (ANALYSIS_LOG, pipelines\linecut_qwp.py,
explorer_scans.json) and the 633 nm campaign `analysis\2026.11.24_TXT12_visable_photocurrent`. Check the
campaign log for newer decisions before relying on this page.

## Scan layout (ZMeter)
- Level 0: galvo line, setters `compensated_target_nidaq_AO0`, `compensated_target_nidaq_AO1` (V).
- Level 1: QWP angle `k10cr1_1_angle` (deg, typically 0–360 in 8° steps, 46 angles; 360 repeats 0).
- Optional level 2: HWP angle `k10cr1_0_angle` (e.g. 0101–0104 at HWP 0° and 45°); one dataset per HWP value.
- Last level: one gate setter: `artificial_channel_n` (n), `artificial_channel_E` (E),
  `keithley24xx_tg_ramp_source_voltage` (Vtg), `keithley24xx_bg_ramp_source_voltage` (Vbg).
  Values fixed during the sweep are in that level's `manual_set_before`.

## Channels and units
- PC: `sr860_0_Y` (and `sr860_0_X` when recorded, 0101 onwards). PC in nA = V × conversion.
  **The conversion is not recorded in the file**: 1e3 nA/V for the 1 MΩ setup (0082–0090),
  1e5 nA/V for the "10 kΩ" setup (0101–0104, 0158 onwards; for 0158+ assumed as for 0101–0104).
- PC X when not recorded: `sr860_0_Y / tan(sr860_0_Theta)` (0082–0090); unreliable where |tan θ| is small.
- Reflection R: `sr860_1_R` × 1e6 → µV. Used for alignment.
- Temperature: `four9_temperature` when recorded; 0158/0159 and the later "ecooldown" scans have none
  (the name gives the temperature; say "from the name").
- Position: µm along the line = AO step × 0.53230 µm/mV (Xuguo, 2026-11-12; one scale for both axes,
  CO2 setup). The 633 nm setup has a different scale (1.36429 µm/mV, 633 campaign run 02).

## n and E
- n, E are ZMeter artificial channels defined by a json of coordinate pairs (Vtg, Vbg) → (n, E).
  Since 2026-11-14 the zero-offset definition `raw\artificial_channel_setting_zero_offset.json`
  (n = E = 0 at Vtg = Vbg = 0) is used; scans before that (0082–0090) were set with the old file
  (+0.0381 offset). Record which file a scan used.

## Fit model (QWP)
J(φ) = D + P1 sin φ + P2 cos φ + C1 sin 2φ + C2 cos 2φ + L1 sin 4φ + L2 cos 4φ (φ = QWP angle).
Defaults: D, C1, L1, L2 (P1, P2, C2 off). Toolbox names: D = a0, P1 = b1, P2 = a1, C1 = b2, C2 = a2,
L1 = b4, L2 = a4. φ = 360° left out by default.
Caveat to keep in every page: a sin 2φ term alone is not proof of CPGE; the QWP zero relative to the input
polarization and the helicity sign are not calibrated, and the band moves by about ±2 points with φ (beam walk).

## Alignment (runs 17/18/22/23)
Shift vs QWP from the reflection of one gate frame (weakest fringes by default), applied unchanged to every
frame and channel. Known limits: the 2-15 (b) line and the 120 K scans align worse (band wobble increases for
most frames, e.g. 0165: median 0.465 → 0.512 points); 0189 was kept raw only (run 73). Always offer raw.

## Device photo
Photo `outputs\images\13_microscope_0048.jpg`, placed with a microscope transform json per cooldown
(e.g. `outputs\tables\60_0164_microscope_transform.json` for the circular cooldown); contacts from
`raw\contact_linecut_settings.json` (contact/linecut tool). The drawn line is the nominal AO grid.
