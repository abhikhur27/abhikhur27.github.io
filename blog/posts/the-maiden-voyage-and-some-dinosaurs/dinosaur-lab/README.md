# Gait Margin

Change a dinosaur-inspired body plan, then inspect the mechanical consequences.
This is a local-first educational experiment with two deliberately different
models: a small browser solver and a deeper articulated MuJoCo benchmark.

**Not predictive paleontology.** Neither model reconstructs an exact dinosaur gait,
top speed, muscle strength or bone fracture. A controller falling over is not
evidence that a real animal could not walk. The first Python controller really
does fail; those failures are included rather than relabeled as successful walks.

## Start in the browser

From this directory:

```powershell
python scripts/serve.py
```

Open <http://127.0.0.1:8794>. The server is manual and loopback-only; stop it with
Ctrl+C. Do not use `file://`: browser modules need HTTP. The helper also fixes
Windows MIME mappings that can make Python's generic server serve `.mjs` as text.
No install or build step is required for the browser. Fonts, code and anatomy data
are local. There is no telemetry, CDN, login, API key or network fetch at runtime.

The seven sliders control skull scale, a rib-cage/torso-width proxy, femur length,
distal-leg length, ground softness, motor budget and target speed. Every change
reruns the fixed-step solver. Playback shows the solved trace, not a prewritten
walking animation. Downloading a run saves its inputs, metrics and full trace.
Keyboard range controls, visible focus, status text, a no-JavaScript fallback and
explicit non-autoplay playback are included. Reduced motion never starts playback.

## Run the deeper Python experiment

Requires Python 3.12+ and CPU MuJoCo. No GPU, renderer, data account or paid API.
Use a fresh environment inside this project for a clean install:

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
.venv/Scripts/python.exe scripts/verify_data.py
.venv/Scripts/python.exe -m unittest discover -s tests
node --test tests/*.test.mjs
.venv/Scripts/python.exe -m gait_margin run --output results/manual
.venv/Scripts/python.exe -m gait_margin sweep --output results/my-sweep
```

The verified execution used the existing CPU runtime on ABHIONEMILLION, MuJoCo
3.17.0 and NumPy 2.5.4. No schedule, background worker or external service was
created. The standalone project does not depend on that machine's paths.

Single counterfactuals and the unconstrained-pitch check:

```powershell
.venv/Scripts/python.exe -m gait_margin run --skull 1.3 --ribs 1.2 --softness 0.5
.venv/Scripts/python.exe -m gait_margin run --free-pitch --output results/free
.venv/Scripts/python.exe -m gait_margin run --dt 0.001 --output results/half-step
```

Each run writes `run.json`, `trace.csv`, and a self-contained `model.xml` with
the source-derived hull geometry embedded. An optional native MuJoCo viewer can
open the saved model. The renderer is not needed for tests or numerical runs.
Sweep output includes 19 independently simulated cases, baseline first, a CSV
summary, and each case's complete trace and model. Fixed controller gains are not
retuned for each body plan.

## Inspect a failure

Click **Try a collapse** for an intentionally underpowered build. The solver loses
support; its recorded torque demand colors the legs green, amber or red relative
to their motor budget. The end of the replay illustrates that result with buckled
legs and a slumped body and neck. This short ending is presentation; the original
solver trace and downloaded results are unchanged. It does not simulate fracture.
Failed slider settings also show the final pose immediately. **Replay collapse**
plays the run again, and **Reset anatomy** restores the baseline. Reduced-motion
users get the final pose without the animated ending. Playback stops offscreen or
when the page is hidden.

## Where the evidence comes from

[Otero et al. (2019)](https://doi.org/10.1038/s41598-019-44037-1) published open
Mussaurus reconstructions. We use their [CC BY 4.0 hull dataset](https://doi.org/10.6084/m9.figshare.7963478.v1),
the adult femur length and adult convex-hull mass estimate. The study did **not**
publish the controller, motor budgets or soil settings used here. See
[DATA_PROVENANCE.md](DATA_PROVENANCE.md) for exact numerical provenance,
checksums, normalization, modifications and all known geometry substitutions.

Bundled research data is about 1.7 MB extracted plus its 492 KB archive, not a
large hidden asset download. Regeneration is offline:

```powershell
.venv/Scripts/python.exe scripts/build_data.py
.venv/Scripts/python.exe scripts/verify_data.py
```

## Mechanics, not a sine-wave puppet

### Browser

The state is body position and velocity. Two spring-damper supports and a
bounded foot-placement/velocity controller produce forces; semi-implicit Euler
at 500 Hz solves `m a = sum(F) + m g`. The contact duty cycle is a chosen
controller schedule, not an inferred biological gait. Feet are anchored in stance
and moved by cubic swing interpolation. Only the visual swing trajectory is
prescribed. Body motion is integrated from force.

For leg direction `u`, axial stiffness is linearized as
`Keff = 1 / (1/Kleg + uz²/Kground)`. Ground sink is calculated from normal
force and used in the drawing; it is not fed back a second time as extra
compliance. Positive-only spring force prevents feet pulling on the floor.
Horizontal force is friction-limited. Two-link inverse kinematics gives a knee
position and flags unreachable geometry. Jacobian-transpose moments estimate
the hip/knee torque needed by massless links. If either exceeds its chosen
budget, that leg's force is scaled down before body acceleration is integrated.

Torque margin is `chosen torque budget / peak requested torque`. A margin below
one is motor saturation, **not bone failure**. The 2.5-baseline-BW force margin is
only a chosen comparison, not a failure criterion validated for Mussaurus.

### Python / MuJoCo

The five source body/head/neck hulls have real compiled inertias. Each hindlimb
has a hip and knee hinge, capsule links and a spherical foot. Two root slides are
unactuated. Default runs fix torso orientation with an ideal level guide; this
removes balance as a confound for the first load benchmark, but also provides
unmeasured external rotational support. `--free-pitch` adds a passive root pitch
joint, not a fifth motor. Roll, yaw and lateral movement remain constrained.

A position/velocity controller targets anchored stance feet and cubic swing
placements. Joint demand includes MuJoCo bias terms and is clipped at the motor
budget before `mj_step`. Real contact forces are obtained with
`mj_contactForce`, not inferred from motion labels. MuJoCo contact softness is
changed through `solref`; this is not a calibrated sediment stiffness or a soil
plasticity model. It is deliberately not numerically equivalent to browser
softness. The model has no bone-damage material law.

The default timestep is 0.002 s with `implicitfast`. The controller is an initial
benchmark, **not a trained or optimized gait**. It can overspeed, saturate and
lose height. Peak demand, applied torque, load, work, ground penetration, joint
limits, pitch, travel and the actual stop time are reported separately. A run
completing its time window does not by itself establish successful locomotion.

## Observed results and interpretation

See [RESULTS.md](RESULTS.md) and [the machine-readable sweep](results/observed/sweep.json).
The browser and Python results must not be pooled: they solve different models.
The useful experiment is how anatomy, support and one controller interact, not a
claim that one particular skull shape is evolutionarily optimal.

The next research steps would be validated extant-animal tests, published joint
centres and segment inertias, muscle/tendon models, controller optimization,
three-dimensional balance, validated material properties and calibrated ground
data. Until then the model cannot estimate fossil bone breakage or exact gait.

## Embedding and email

Copy this directory as a static asset folder. Serve `.mjs` as JavaScript and
preserve relative paths. Entry: `index.html`. A host can embed it without scripts
in the parent page:

```html
<iframe src="/labs/gait-margin/index.html"
  title="Gait Margin, an educational dinosaur mechanics experiment"
  loading="lazy" style="width:100%;height:1600px;border:0"
  sandbox="allow-scripts allow-downloads allow-same-origin allow-popups"></iframe>
```

Use a responsive height appropriate for the host, and provide an adjacent full-page
link. No `postMessage` listener or parent-page access is required. Optional
`?repo=https://…&source=https://…` query parameters replace the documentation and
source-download destinations after the parent chooses verified public URLs.

Email is **a static linked preview**, not a promise of live email physics. Link
`preview.png` or `preview.svg` to the deployed interactive. PNG is safer for email
clients. The parent must set the final destination after publication; this package
contains no fabricated repository URL. `scripts/package_source.py` creates the
local source ZIP and excludes private screenshots, browser state and environments.

## Stable files and interfaces

- `index.html`, `web/*`: standalone browser surface; no framework/build service.
- `web/physics.mjs`: `createModel(input)`, `simulate(input, seconds)`;
  run schema `gait-margin-run/v1`, SI units except explicitly normalized metrics.
- `gait_margin.dynamics`: `build_model(**parameters)`, `run(**parameters)`;
  run schema `gait-margin-mujoco/v1`, SI units. Both reject nonfinite/out-of-range inputs.
- `data/morphology.json`: derived anatomy schema `gait-margin-morphology/v1`.
- `results/observed`: verified 19-case run evidence, not hypothetical example output.
- `tests`: invalid input, topology, units, analytic tetrahedron, determinism,
  gravity integration, compliance, actual contacts, free pitch, limits, persistence
  and portable MIME checks. `VERIFICATION.md` records the observed checks.

Original code: MIT. Source data: CC BY 4.0, attribution retained. Fonts: SIL OFL.
