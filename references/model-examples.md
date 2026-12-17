# Optional model examples

Use these only when the experiment and researcher call for them. Preserve an existing equation and conventions rather than adopting these automatically.

## Rotating quarter-wave plate

One useful current model is

`I(q) = I0 + C sin[2(q − q0)] + L sin[4(q − q0) + delta] + m q + n q²`.

State that angles are degrees and convert harmonic arguments to radians internally. Expose moving-background, component, fixed/free q0 and fixed/free delta choices. Disabling the background sets m=n=0 in the calculation. Specify amplitude/sign and phase-period conventions. Under a nonnegative-amplitude convention, phase carries the corresponding sign information.

Distinguish recorded mechanical angle from angle relative to scan start: changing the origin affects the polynomial coefficients and I0. A fitted twofold component alone does not establish CPGE.

## Rotating half-wave plate with fixed quarter-wave plate

An alternative model is

`I(h) = I0 + A4 cos[4(h − h0) + phase] + m h + n h²`.

Expose a fixed shared phase/value or free phase at each condition. A fixed phase can use signed A4; a free-phase amplitude convention can use A4≥0 with separate phase. Plot the combined fourfold amplitude, not separate cosine/sine coefficients unless requested. Do not silently identify this A4 with the circular component of a rotating-QWP fit.

## Time relaxation

For a requested single-exponential description:

`I(t) = I_inf + A exp[−(t − t0)/tau]`.

Expose fit-window bounds and time origin, keep measured points outside the fit interval visible, and report tau with units in the legend/table. Flag weak constraints, especially when tau greatly exceeds the fitted window. Do not assume a programmed counter is elapsed time; retain any timing estimate and assumption explicitly. A successful fit alone does not prove a capacitor or other circuit mechanism.
