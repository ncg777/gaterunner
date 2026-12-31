# GateRunner

## 2026.12.31

- Search for a control in **Automation** or **Return motion**, then choose **Add lane**. Compare curves on a shared beat grid, zoom, collapse lanes and preview loop repeats.
- Use **Point** for breakpoints, **Pencil** to redraw a passage and **Erase** to remove handles. Each lane has point undo and redo. See the [implementation plan](AUTOMATION_LANES.md).

## 2026.12.25

- Fixed the playback error when selecting a sidechain key track with a worklet synth or Master Pulse active.

## 2026.12.24

- In **Drive**, select a key track under **Sidechain compressor**. The stereo peak of the key after effects, fades and mute controls the target's dry gain. Sends remain independent. Off, a missing key or a muted key leaves the target uncompressed after release.
- In **Automation**, add a motion curve and choose Drive input, Mix, an active built-in or custom coefficient, Tanh drive, compressor settings or a continuous insert effect control. Enable the effect and development. Loop repeats the segment from the first point to the last. Match the endpoints for a smooth cycle.
- Level, Drive input, Mix and Tanh drive support live scheduling. Coefficient, compressor and other insert curves use the native render path for playback and WAV export. Curve selection, routing, switches, synced divisions and stage counts remain static.
- Run `node --import tsx cli/benchWorklet.mjs` to measure active generator processing with constant parameters.

GateRunner turns short sequences of integers into playable, evolving harmony. Each
integer is a bitmask over a Forte-number pitch-class set, so one compact value can
describe a note or an entire chord. Build multitrack patterns in the browser, shape
them with the built-in tonewheel synth and effects, then export the result as MIDI,
WAV, a reusable preset, or a shareable URL.

**[Open the live app](https://ncg777.github.io/gaterunner/)**

**Read next:** [Complete help & tutorials](HELP.md) | [Quick Start](#quick-start) | [Examples](#examples) |
[Encoding](#how-the-encoding-works) | [Feature Guide](#feature-guide) |
[CLI](#cli-and-automation) | [Developer Guide](#developer-guide) |
[MCP server](MCP.md) |
[Contributing](#contributing)

## Why GateRunner?

Algorithmic composition often means choosing between writing custom music code and
manually programming a DAW. GateRunner provides a smaller feedback loop: type a
numeric pattern, immediately hear how it maps onto a pitch-class set, change its
rhythm or sound, and export the useful result.

It is useful for:

- Sketching chord progressions and arpeggios from compact numeric sequences.
- Exploring Forte pitch-class sets without calculating every voicing by hand.
- Building polymetric melodic and rhythmic loops with independent track timing.
- Creating deterministic MIDI or WAV fixtures from the command line.
- Designing animated tonewheel and spectral sounds directly in the browser.

## Key Features

- **Bitmask sequencing:** encode notes and chords as nonnegative integers against a
  selected Forte pitch-class set.
- **Multitrack arrangement:** combine melodic and drum tracks with per-track meter,
  delay, phase, repeats, padding, fades, time warp, mute, and solo.
  Phase shifts note onsets by 0–1 steps within each sequence, wrapping at its end
  without changing the pattern or song loop length, including fractional values.
- **Song-level gating:** use the `B` sequence to switch tracks on and off across
  equal sections of the loop.
- **Integrated synthesis:** use tonewheel drawbars, sparse multidimensional
  wavetables, spectral transforms, modal percussion, variable pulse spectra,
  virtual analog, two-operator FM, plucked strings, granular samples, modulation, filters, and effects.
- **Browser and CLI export:** generate MIDI for a DAW or render deterministic WAV
  files; CLI rendering supports reusable workers and parallel tracks.
- **Portable projects:** save named presets locally, import or export JSON libraries,
  and share a working draft through its URL.
- **Installable web app:** use the hosted PWA or run the Vue application locally.

Version **2026.12.14** adds **Virtual analog** in either engine slot. Start with
Twin saws, Round bass, Slow beating pad, Hollow fifth, Bright strings,
Prime chimes or Binary haze.

Version **2026.12.10** adds Overview, Split and Editor modes, a resizable
desktop split, and an Inspector toggle beside the transport.

Version **2026.12.9** shows calculated note lengths in the piano roll using
**Track Note Length** and **Fixed Note Length**.

Version **2026.12.8** adds continuous scrolling and time zoom to the note and
drum editors. Step numbers and lane names stay in view, and **Fit sequence**
shows the whole pattern.

Version **2026.12.07** uses a single **Play/Stop** control that also cancels
playback preparation.

Version **2026.11.13** keeps the loop and playhead in time when you change BPM
during live audio or MIDI playback. Tempo changes take effect after the queued
audio window. Stop rendered Development playback before changing its tempo.

Version **2026.11.03** replaces the long help dialog with a compact, searchable
guide: a grouped table of contents, seven tutorials, detailed feature references,
section jumps, related topics and Back navigation. Press **F1** or the editor's
**Help** button for context, then **Open controls** to return to the relevant panel.
On phones the contents and article share the same space. The [full manual](HELP.md)
is generated from the same content as in-app help and includes corrected timing,
wavetable, storage and export instructions.

Version **2026.11.02** added graphical automation in **Automation** and
**Routing → Return motion**. Click a graph to add points, drag handles to shape a
curve, and use the selected-point inputs or expandable **All points** table for
precise values. Beat snapping defaults to a quarter beat; choose another division
or Off. Arrow keys adjust focused points, Delete removes them, and Escape cancels
a drag. **From**, **To**, and **Fit all** control the visible beat range. Track
and return curves retain their existing project format and playback behavior.

![Graphical automation editor](screenshots/automation-desktop.png)

[Mobile automation editor](screenshots/automation-mobile.png).

Version **2026.10.13** adds an optional second synth engine per melodic track.
In **Generator**, choose **Amplitude modulation (AM)** or **Ring modulation (RM)**
under **Combine engines**, then edit **Engine A · Carrier** and **Engine B · Modulator**.
Set modulation depth and B's frequency ratio to shape the result. Existing projects
default to **Single engine** and retain their original sound.

Version **2026.10.9** added five generators: **Modal percussion**, **Variable pulse**,
**Two-operator FM**, **Plucked string**, and **Granular sampler**. Select them in
**Generator → Synth engine**. Their sound controls, envelopes, modulation and
effects work in browser playback, browser WAV export and native CLI rendering.

Version **2026.10.7** added optional phrase banks, musical sections, conditional
choices, per-step accents/ties/slides and drum locks, motion curves/sound snapshots,
shared dub returns, portable samples and resampling. Use **Phrases**, **Articulation**,
**Automation**, **Routing**, **Samples** and **Render** in the editor dock for these
controls. Existing projects retain their original behavior.
The [development studio guide](DEVELOPMENT_STUDIO.md) covers the demonstration,
processing rules, compatibility, API, excerpt/stem export and measured performance.

## Quick Start

### Try It in the Browser

1. Open the [live app](https://ncg777.github.io/gaterunner/).
2. Select the Forte set `7-35.11`, whose positions begin C, D, E, F, G, A, B.
3. In a melodic track, enter `1 2 4 8 3 5 7` as the sequence.
4. Press **Play**. The powers of two produce single notes; `3`, `5`, and `7`
   produce increasingly dense chords.
5. Change the track's timing or open **Generator** to shape the sound.
6. Use the transport actions to export MIDI or WAV, or use **Save As** to keep the
   pattern as a named preset.

The sequence is interpreted one integer at a time. With `7-35.11`, the first few
values are:

| Value | Binary | Active positions | Result |
| ---: | :---: | :--- | :--- |
| `1` | `0001` | 0 | C |
| `2` | `0010` | 1 | D |
| `3` | `0011` | 0, 1 | C + D |
| `5` | `0101` | 0, 2 | C + E |
| `7` | `0111` | 0, 1, 2 | C + D + E |

Binary is shown in conventional most-significant-bit-first notation. GateRunner
numbers positions from the least significant bit, so bit 0 is the rightmost digit.

### Run It Locally

Prerequisites are a current Node.js LTS release and Corepack. The repository pins
Yarn `4.17.0` in `package.json`.

```sh
git clone https://github.com/ncg777/gaterunner.git
cd gaterunner
corepack enable
yarn install
yarn dev
```

Open the local URL printed by Vite. The development server defaults to port `3000`.

For a production build:

```sh
yarn build
```

The build runs the Vue/TypeScript type check and writes the deployable site to
`docs/`.

## Examples

### Build a Progression from Set Relationships

Start with `1 2 4 8` to hear adjacent positions of the selected set separately.
Then replace it with `3 6 12` to hear overlapping two-position shapes, or with
`7 14 28` to move a three-position shape through the set. Changing the Forte set
remaps the same bit relationships to different pitch material without rewriting the
sequence.

### Arrange Two Tracks with `B`

Create two tracks and enter `1 2 3 0` in **Track Activation (B)**. Across the four
equal sections of the full loop, GateRunner plays:

| Section | Mask | Active tracks |
| ---: | ---: | :--- |
| 1 | `1` | Track 1 |
| 2 | `2` | Track 2 |
| 3 | `3` | Tracks 1 and 2 |
| 4 | `0` | Silence |

This is a compact way to audition call-and-response, layer entrances, and whole-loop
arrangements without duplicating notes.

### Move a Sketch into a DAW

Build and audition the loop in the browser, choose **Export Preset** to preserve the
source settings, and export MIDI for editing or orchestration in a DAW. Export WAV
when the GateRunner synth sound is part of the result. The same exported preset can
also drive repeatable CLI generation:

```sh
yarn cli --format midi --output sketch.mid --preset preset.json
yarn cli --format wav --output sketch.wav --preset preset.json
```

## How the Encoding Works

For each sequence value, GateRunner:

1. Reads the value as a nonnegative integer bitmask.
2. Maps each set bit to that position in the selected pitch-class set.
3. Continues the set octavewise through the available MIDI range.
4. Plays all active positions together as a chord.

For example, `5` is binary `101`, so positions 0 and 2 are active. In a set whose
first positions are C, D, and E, the result is C + E. The value `7` is binary `111`,
so it produces C + D + E. Powers of two contain one set bit and therefore produce
single notes.

## Feature Guide

### Studio Workspace

The interface keeps the transport, arrangement and selected-track editor together.
Use **Arrangement** for the beat ruler and colored pattern previews, or **Mixer**
for track/master gain faders and mute/solo controls. Drag a track row to reorder it;
double-click a pattern to open its sequence in the editor. Timeline zoom changes
the display without changing the music.

Note previews use the playback schedule, so their positions and lengths reflect
note length, rests, phase, time warp, activation and phrase articulation. Note
tails can extend past a pattern boundary; the display ends at the song loop.
On small screens, track controls sit above their timelines and the transport
stays visible while scrolling. The track **⋮** menu offers duplicate, delete,
and move-up/down actions, including touch reordering.

Under **Track editor → Sequence**, enter space-separated integers in the
**Integer sequence** box above the grid, for example `1 2 4 8 3 5 7 0`.
The grid edits the same masks. Click cells to toggle notes or drum hits, add 16 empty steps, or
double a pattern. Drum edits preserve other lanes and their velocity values; new
hits use full velocity. Row and step navigation reach longer patterns. Negative
melodic masks and values beyond safe integer precision remain available through
the original text field.

For developed tracks, the **Editing pattern** selector switches between the base
sequence and saved phrases. Double-clicking a section selects its phrase directly.
**Phrases**, **Articulation**, **Automation**, **Routing**, **Samples**, and **Render**
open the existing studio tools in the same editor dock. Enable **Develop this
track** to use its phrases, articulation, and automation.

The inspector provides harmony, tuning, track gain/velocity and master controls.
Collapse the inspector or editor for more room. Press **Space** to play/stop while
focus is outside editable controls. **Audio / MIDI** contains device and buffering
settings; **Export** offers MIDI, WAV and the advanced rendering tools. The project
browser, save button and **Project** menu retain preset and library management.

### Master Pulse

Open **Master Output → Master Pulse** in the inspector to apply one linked stereo
volume envelope to the whole mix, including reverb and shared returns. Choose
**Sine** or **Triangle** for tremolo, or **Pulse · isochronic style** for regularly
spaced pulses. Set **Depth** from subtle movement to full silence between pulses.
Pulse mode adds **Pulse width** (audible portion of each cycle) and **Edge softness**
(rounded transitions; automatically shortened to fit narrow or fast pulses).

Rate can run freely at **0.1–80 Hz** or follow dotted/triplet **Tempo sync** divisions.
Master Pulse, filter and modulation LFOs, wavetable LFOs, chorus, flanger, phaser,
and echo all support **1/64**, **1/64D** (dotted), and **1/64T** (triplet).
Delta, Theta, Alpha, Beta and Gamma shortcuts select example frequencies only;
they do not promise particular mental states. The envelope preview shows two cycles.
The effect starts at a predictable phase on Play/Restart and stays continuous across
loops and live edits. Bypass and parameter changes use a short smoothing ramp.

Master Pulse follows master gain and soft clipping, so it attenuates the output
without raising its ceiling. Browser playback, browser WAV and CLI WAV exports
use the same envelope; excerpts keep their position in the full-song pulse cycle.
Settings travel in presets and shared project URLs as `masterPulse`, defaulting to
disabled for older projects. MIDI is unchanged. Stems remain before the master
stage; their manifest includes the pulse settings and song-time offset.

CLI example:

```sh
yarn cli --format wav --output pulse.wav --master-pulse '{"enabled":true,"shape":"pulse","frequency":10,"depth":1,"width":0.5,"edgeMs":5}'
```

### Presets

GateRunner stores sequences as named presets in the browser.

Libraries are stored in IndexedDB, so projects with embedded samples and large
arrangements can be imported without hitting localStorage's small quota. Existing
localStorage presets migrate automatically after a successful save. Imports and
other library changes take effect only after storage commits; a failed save keeps
the previous library and draft. Export JSON libraries for portable backups.

- The selected preset loads into the working draft.
- Editing controls updates the working draft immediately for playback, MIDI export, and URL sharing.
- Use **Save** to update the selected preset, or enter a name to save an unnamed draft.
- Use **Save As** to create a new preset from the current draft.
- Use **New** to start an unnamed draft with the default pattern, or **Clear** for
  default settings and one empty melodic track. Neither action creates a library
  entry or changes saved presets. The toolbar shows **Untitled draft** and **Draft**
  until you save; save or export it before closing or reloading the page.
- Existing single-preset local storage data is migrated automatically the first time the new preset system loads.

### Multidimensional Tonewheel Wavetables

Each additive or Partial Bank track can morph Tonewheel, Waveform, Sequence and
Binary source snapshots in a sparse multidimensional wavetable from **Generator**.

- First enabling the wavetable creates a **Brightness** axis and **Configuration 1**
  and **Configuration 2**, both copied from the current source. Edit the configurations
  to create different endpoints; enabling alone does not create a brighter sound.
- Add independent morph axes without having to fill every corner of a hypercube.
- Move the axis controls to crossfade smoothly between all nearby configurations.
- **Copy configuration here** copies the selected source at the current axis
  position; it does not capture the interpolated blend. Rename and edit the copy.
- Legacy drawbar-only configurations remain readable. Mixed source configurations
  retain their own source snapshots; older app versions may not reproduce them.
- Add up to eight **Vector LFOs** and route each one independently and bipolarly to
  every morph axis, inspired by Prophet VS vector motion and Wavestation wave sequencing.
- LFOs support free rates or dotted/triplet tempo divisions, free/note/song phase modes,
  bipolar or unipolar output, phase offset, smoothing, and smooth-random motion.
- Note retrigger restarts the track-wide vector trajectory for all sounding voices so
  the shared timbral space stays coherent during polyphonic passages.
- Later LFOs can take an earlier LFO as an FM source, creating acyclic cascades similar
  to modern wavetable modulation matrices while keeping playback deterministic.
- Browser playback updates the spectrum at control rate; browser and CLI WAV exports
  render the same modulation against absolute song time.

### Melodic Sound Palette

Choose among ten synth engines in the Generator tab.

- **Additive** keeps tonewheel drawbars, classic Fourier waveforms, sequence and binary
  partial sources, spectrum transforms, unison, and multidimensional wavetable morphing.
- **Partial Bank** gives each partial an independent, fractional frequency. Choose among
  20 position functions, morph between two functions, and modulate their parameters with
  envelopes or LFOs. The existing partial sources and wavetables supply amplitudes.
  See the [Partial Bank guide](PARTIAL_BANK.md) for functions, recipes, and implementation details.
- **Resonant noise** uses real white, pink or brown noise through 1-8 parallel bandpass
  resonators. Controls include A4-reference frequency, pitch tracking, Q, harmonic spacing,
  odd/even balance, tilt, dry blend, an independent resonator ADSR and a frequency LFO.
- **Vocal choir** combines band-limited saw sources and breath through five formants per
  note. Choose Ah/Eh/Ee/Oh/Oo, a target vowel and blend, transition duration, vocal tract
  shift, bandwidth, brightness, breath, 1-8 ensemble singers, detune and vibrato. Each
  formant also has its own tuning offset and gain. Zero transition time fixes the blend;
  otherwise every attack starts at the first vowel and moves toward the target blend.
- The original four engines use the shared amp/pitch envelopes, polyphony, mono glide, track
  filter, modulation, waveshaper and effects. Resonator and formant motion is per voice.
  Choir ensemble controls replace additive unison. Additive and Partial Bank retain
  the separate breath layer; noise and choir have their own noise/breath controls.
- Active legacy wind/resonance/noise waveforms migrate to Resonant noise; Choir Ah/Oh
  migrate to Vocal choir. Explicit modes and inactive waveform metadata are preserved.
  Old additive wavetable snapshots retain their original spectra for compatibility.
- Settings are stored as `synthMode`, `partialBank`, `noiseEngine` and `choirEngine` in presets,
  shared URLs and CLI `--tracks` JSON. Both browser WAV export and native CLI rendering
  support the engines. Native exports use seeded noise; browser and native rendering
  share parameter definitions but do not produce identical noise samples or oscillator phases.

These are controllable source/filter instruments, not sampled woodwind or choir libraries.
The formant architecture follows the [source/filter model](https://dsprelated.com/freebooks/pasp/Formant_Synthesis_Models.html).

### Combining Two Engines

Each melodic track can use any synth mode for A and B independently, including
tonewheel, waveform, sequence, binary, Partial Bank, noise, choir, and the five newer
generators. B has its own spectrum, wavetable, unison (for additive/Partial Bank),
sample selection and source modulation. Its frequency ratio ranges from 0.125 to
8 times the played note. Both sources follow the track's pitch envelope and glide.
The combined signal uses the track's amplitude envelope, filter and effects.

AM varies A's amplitude with a unipolar B signal; RM multiplies A by bipolar B,
producing sum and difference frequencies. B is bounded to −1…1 before multiplication.
Depth blends between the original A sound and the combined sound. At zero depth or
in Single engine mode, B is bypassed entirely and requires no sample asset.
Switching back to Single engine retains B's settings for later use.

The optional `engineCombination` object stores `mode` (`off`, `am`, `rm`), `depth`
(0–1), `frequencyRatio`, and `engineB` (the second engine's settings). A keeps the
existing top-level track fields, so older presets and URLs require no migration.
The settings survive preset import/export, URL sharing and CLI `--tracks`/`--preset`
input, and affect browser playback, browser WAV export and native CLI rendering.
MIDI retains the track's original note events.

### Virtual analog

Set `synthMode` to `"virtual-analog"` and edit `generatorEngines["virtual-analog"]`.
Choose Saw, Triangle, Pulse, Sine, Sine⁹, Fejér, Primes or Thue–Morse independently
for A and B. **Analog math shape** morphs the last four from their fundamental
to a power of sine, a tapered cosine sum, a prime harmonic series or a spectrum
with binary parity signs. Octave tables limit upper harmonics. Blend in a sine
sub and noise, then drive a key-tracked resonant low-pass (12 or 24 dB/octave),
band-pass or high-pass filter. Route envelopes and LFOs to **Analog cutoff**
(semitones), **Analog oscillator balance** and **Pulse width**. The track filter
is independent. Saw and pulse use PolyBLEP edge correction. High notes and strong
drive can still alias. Legacy `generatorType` and `virtualAnalogSynth` stay inactive.

### Generators Added in 2026.10.9

- **Modal percussion** strikes 1–16 independently decaying sine modes. Bell, bar,
  glass and harmonic registrations provide frequency ratios. Ring decay controls
  the fundamental's time to fall 60 dB; high mode damping shortens higher modes.
  Strike brightness controls their relative amplitudes; strike noise adds a brief
  attack. This is a compact modal instrument, not a complete physical simulation.
- **Variable pulse** continuously varies the width of the existing signed
  pulse-spectrum family, with 1–64 harmonics. Route an envelope or LFO to
  **Pulse width** for animated timbres. Like the fixed pulse spectra, this is a
  Fourier source; it does not promise an exact rectangular waveform.
- **Two-operator FM** uses a sine carrier, a sine modulator, a fractional frequency
  ratio and a modulation index, with an independent modulation ADSR. **FM index**
  is also a matrix destination. Four-times oversampling and a low-pass decimator
  reduce aliasing; the index is reduced near Nyquist to limit sidebands. Extreme
  settings can still alias. The new `synthMode: "fm"` is separate from the retired
  `generatorType`/`fmSynth` fields, which remain ignored on legacy import.
- **Plucked string** uses seeded, position-colored excitation in a fractional-delay
  feedback loop. String decay controls loop loss; brightness controls additional
  high-frequency damping. **Pluck brightness** is a matrix destination. Tuning is
  clamped to 20–8,000 Hz (or one quarter of the sample rate, if lower).
- **Granular sampler** selects one existing sample asset. Import a WAV in
  **Samples** in the editor dock, then select it in **Grain sample**.
  Root note defines sample tuning; grain size, density, position, position scatter,
  pitch scatter and seed shape the cloud. **Grain position** and **Grain size**
  are matrix destinations. Hann windows and overlap normalization bound the level;
  each voice has a pool of 32 grains and skips launches when that pool is full.
  Grains wrap within the complete sample. Release stops new launches; existing
  grains finish within the shared amp envelope's release. Stereo assets are mixed
  to mono before track pan/effects. Granular takes precedence over a studio melodic
  sample replacement; other engines still allow those replacements.

All five use the shared amp/pitch envelopes, voice filter, polyphony, mono glide,
pitch/level/pan/filter modulation, track inserts and sends. They have one source
per note; additive unison and wavetable controls apply to Additive and Partial
Bank. Modal and plucked attacks restrike unless an overlapping mono legato note
retains the source. Grain size/position edits affect new grains while sounding
grains retain their captured window and position.

Controls persist under `generatorEngines` in presets, project URLs and CLI
`--tracks` input. Granular stores an asset hash, with PCM in the project's existing
`studio.assets` pool. Preset libraries and portable project packages retain both;
missing or modified sample assets fail playback/export explicitly. Use portable
packages for large samples rather than embedding them in URLs.

Browser sources use an AudioWorklet and require a secure context (HTTPS or
localhost). The browser and native renderer share the sample-level DSP; pitch and
control-clock alignment can still differ between render paths. The processor module
loads once per audio context, and each context shares one uploaded copy of a sample
across its granular voices. Existing generators do not require the new worklet.

### Procedural Partial Sources

Select **Sequence** or **Binary** as the **Partial source** to generate amplitudes
for 1–64 musical harmonics. Sequence choices include natural numbers, Fibonacci,
primes, powers of two, Thue–Morse, triangular and Lucas numbers, divisor counts,
Stern's diatomic sequence, Euler's totient sequence, and Recamán's sequence.
Binary modes derive amplitudes from n = 0, 1, 2, and so on, with n = 0
controlling harmonic 1. Every binary mode therefore starts with a silent fundamental:

- **Popcount**, **parity**, and **selected bit** count set bits, reduce that count
  modulo 2, or extract bit 0–5.
- **Gray code** uses `n ^ (n >> 1)` directly; **Gray popcount** counts its set bits.
- **Bit length** counts significant bits, producing 0, 1, 2, 2, 3, 3, 3, 3, ….
- **Ruler** counts trailing zeros in `n + 1`, producing 0, 1, 0, 2, 0, 1, 0, 3, ….
- **Longest one-run** measures the longest consecutive group of set bits;
  **one-run count** counts separate groups of set bits.
- **Rudin–Shapiro** is the parity of overlapping `11` pairs, calculated as
  `popcount(n & (n >> 1)) % 2`.
- **Bit reversal** reverses the lowest `bitWidth` bits. Width is 1–6 and defaults
  to 6; shorter widths repeat every $2^{\text{bitWidth}}$ indices because higher
  bits are ignored. Width 3 starts 0, 4, 2, 6, 1, 5, 3, 7.

Thue–Morse and Recamán also start at n = 0, with their first value controlling
harmonic 1.

Amplitude mappings are linear, power, square root, inverse, logarithmic
($\log_2(1+w)$), inverse square root, saturating ($w/(1+w)$), and raw modulo.
Inverse mappings keep an input zero silent. Modulo uses `value % mappingModulus`,
so exact multiples of the modulus become silent.

Harmonic masks keep odd, even, prime, Fibonacci, power-of-two, square, triangular,
or Thue–Morse harmonic numbers. A periodic mask keeps harmonics satisfying
`(harmonic - 1) % maskPeriod === maskOffset`; for example, period 4 and offset 0
keep harmonics 1, 5, 9, and so on. Any non-None mask can be inverted. Choosing
None clears inversion rather than producing a silent spectrum.

The processing order is base amplitude → mapping → mask/inversion → spectral tilt
→ optional peak normalization. These settings persist inside `partialGenerator`
as `mapping`, `exponent`, `mappingModulus`, `mask`, `invertMask`, `maskPeriod`,
`maskOffset`, `bit`, `bitWidth`, `tilt`, and `normalize`. Defaults preserve
existing preset sounds.
Browser playback, the spectrum preview, multidimensional wavetable sources, and
CLI WAV rendering all use the same generated spectrum. MIDI is unchanged.

### Waveform Spectral Transforms

Select **Waveform** as the **Partial source** in a melodic track's **Generator** tab.
Its harmonic spectrum can be reshaped before envelopes, filters, and effects:

- **Harmonic count** (1–64) limits the highest musical harmonic.
- **Harmonic mask** supports the same number-family, periodic, and inverted masks
  as procedural sources.
- **Spectral tilt** (−24 to +24 dB/octave) darkens or brightens the spectrum relative
  to the fundamental.
- **Spectral contrast** (0.25–4) raises each partial's magnitude to that power.
  Below 1 flattens magnitude differences; above 1 emphasizes stronger partials.
  Coefficient signs and zero amplitudes are preserved.
- **Odd/even balance** (−24 to +24 dB) favors odd harmonics at negative values
  and even harmonics at positive values by attenuating the opposite group.
- **Peak normalization** optionally scales the largest absolute partial to 1
  after all transforms. This is spectral normalization, not a loudness limiter;
  strong positive tilt without normalization can substantially increase level.

The order is harmonic limit/mask → contrast → tilt and balance → normalization.
The live spectrum preview, browser playback/WAV export, and CLI WAV generation
use the same transformed coefficients. MIDI is unchanged. Pink and brown spectrum
waveforms use deterministic signed coefficients with $1/\sqrt{h}$ and $1/h$
amplitude envelopes. They are periodic, follow note pitch, and support the same
transforms, unison, preview, and multidimensional wavetable crossfades.

Defaults (64 harmonics, no mask, 0 dB tilt/balance, contrast 1, normalization off)
preserve existing waveform sounds. Settings persist with presets, copies, JSON
export/import, and shared URLs inside `partialGenerator` using `harmonicCount`,
`mask`, `invertMask`, `maskPeriod`, `maskOffset`, `tilt`, `contrast`,
`oddEvenBalance`, and `normalize`.

### Waveshaper And Tanh Drive

The **Drive** tab has an optional waveshaper for each melodic or rhythmic track,
independent of the existing **Tanh Drive** control. The signal order is:

```text
track source sum -> optional waveshaper -> limiterGain (Tanh Drive) -> tanh lookup -> track gain -> downstream effects
```

- Choose from **33 built-in curves**, or select **Custom**. The sine family includes
  Sine Fold (`sin(k*x)`), Sine Phase (`sin(k*x+p)`), Cosine Bend, Nested Sine
  (`sin(a*sin(b*x))`), Sine Phase Modulation, Dual Sine, Odd/Even Harmonic Sine,
  Power Sine, and Damped Sine. Other groups cover saturation, folding/rectification,
  polynomials, bells, and identity.
- In a custom formula, `x` is the signed input sample, not time. `PI` and `E` are
  constants. Valid free variables, such as `k` and `p` in `sin(k*x+p)`, become
  parameter controls automatically. For example, `sin(PI*x/2)` needs no parameters,
  while `tanh(amount*x)` creates an `amount` control.
- Each custom parameter stores its value and editable **Min**, **Max**, and **Step**.
  Min must be less than Max; Step must be positive and no larger than the range.
  These are numeric controls, not automation lanes. The transfer graph is read-only;
  drawing curves and parameter automation are not supported.
- Curves are sampled over the signed domain `[-1, 1]`. Native Web Audio lookup
  clamps driven inputs outside that domain to the nearest endpoint; the CLI matches
  that lookup behavior. Finite formula outputs are clipped to `[-1, 1]`, not rescaled.
  Invalid syntax or non-finite math detected during curve validation bypasses the
  **whole new effect**, including its drive, wet path, and DC filter. For example,
  `sqrt(x)` fails on negative inputs and `1/x` fails at zero. The legacy tanh stage
  still runs; invalid math does not mute the track or disable Tanh Drive.
- **Input Drive** (-24 to +36 dB) drives only the new effect's wet path. **Mix**
  (0%-100%) blends the untouched dry signal with the shaped wet signal. **DC block**
  optionally applies a 10 Hz high-pass filter to the wet signal after shaping;
  browser and CLI use shared filter coefficients. Neither transfer stage uses
  oversampling, so strong nonlinear shaping can alias.
- **Tanh Drive** (`limiterGain`, -48 to +72 dB) is a separate gain before the legacy
  tanh lookup. Its native transfer table also covers `[-1, 1]` and clamps at the
  endpoints: the output of this stage is bounded near `+/-0.7616` (`tanh(1)`), not
  unrestricted `tanh(drivenInput)` approaching `+/-1`. Track gain and downstream
  processing follow it, so this is not a bound on the final mix.
- New and older presets without waveshaper settings default to **off**, Sine Fold,
  0 dB Input Drive, 100% Mix, and DC block on. Switching curves or disabling the
  effect retains the custom formula, parameter metadata, and per-built-in values.
  Save/Save As, track copying/merging, and preset/library JSON export-import retain
  these nested settings independently. Editing them marks the draft as changed,
  including when the effect is off. Waveshaping does not change MIDI output.

Browser playback and browser WAV export use the same audio graph. Native CLI WAV
rendering retains the browser's saved effect controls: bus vibrato, stereo tremolo,
chorus, flanger, phaser, echo, filter LFO and rolloff, and convolution reverb. The
filter LFO's **Phase mode** supports free running, retriggering on each track note
event, and retriggering when the song is played (the default), matching the vector LFO. Melodic
voices have independent filters before track distortion; drum filters follow the
track effects, and per-drum drive, filters and sends are applied at the lane output.
Both engines use the same deterministic, calibrated pink-noise reverb impulse.
Global Reverb's **Decay Curvature** (`reverb.decayCurve`, 0.1–10) shapes its fade:
1 preserves the original exponential decay, lower values fade earlier, and higher
values hold longer before falling away. Decay duration and pre-delay stay fixed.
The control is saved in presets and applies to playback and WAV export, including
CLI rendering with `--reverb '{"decay":3,"decayCurve":2}'`. Older presets default to 1.
Native amplitude and pitch envelopes follow the browser's curves and smoothing;
unison uses the same oscillator gain and coherent starting phases on a mono bus.
Each voice then diverges at its own detuned frequency. New tracks default to
12 cents of Unison detune; an explicitly saved zero remains zero. Drum voices
use the browser's tone, noise, FM, transient and wash layers with matching trigger
durations, layer filters and velocity gain ramps.
Overlapping melodic notes use the browser's voice-stealing policy, and mono legato
preserves envelope timing and oscillator phase. Track phase offsets also survive
preset import and affect both MIDI and WAV timing.

Native synthesis uses its own oscillator and noise implementations;
sample-identical browser output is not guaranteed. In particular, Web Audio's
control signals affect off-grid oscillator starts, and phaser feedback traversal
can shift its forward path by a render quantum. Browser comparison checks cover
envelopes, quantum-aligned unison synthesis and deterministic effect paths,
including zero-feedback phaser sweeps. **CLI WAV compatibility:** synthesis levels,
envelopes, unison, drum layers, effect routing, echo repeats, stereo modulation,
lane processing and reverb have changed; refresh audio/hash references
deliberately. Audio-only settings leave MIDI unchanged; phase now affects timing.
Browser drum routing now sends each layer through its intended gain and filter;
this also changes browser percussion output and restores those layer controls.

### Import And Export

Preset files use JSON.

- **Export Preset** writes the current preset draft to a single-preset JSON file.
- **Export Library** writes the full preset library to a JSON file.
- **Import JSON** accepts either file type and adds imported presets without overwriting existing ones.
- If an imported preset name already exists, GateRunner keeps both presets by renaming the imported one.

### Track Timing

Each track can add silence around its sequence and fades across its full scheduled duration.

- **Delay** is applied once before the track begins.
- Every repeat schedules **Padding Before**, then the sequence, then **Padding After**.
- Padding and fade durations are measured in that track's bars, using its numerator and the shared BPM.
- A fade value of `0` disables that fade. Fade in starts after the one-time delay, and fade out ends after the final repeat's after-padding.
- Live playback and browser/CLI WAV export apply the fades. Browser and CLI MIDI export preserve the padded note timing.

### Track Activation (B)

GateRunner can optionally gate tracks across the full song loop with a song-level bitmask sequence `B`.

- Enter `B` in the collapsible **Track Activation (B)** section above the track strip.
- `B` is a whitespace-separated sequence of nonnegative decimal integer masks, for example `1 2 3 0`.
- Blank input disables the feature; every track stays active for the whole loop.
- When `B` has `N` values, the full longest-track loop duration is split into `N` equal wall-clock chunks.
- Bit 0 controls the first track, bit 1 the second, and so on. Deleting or reordering tracks shifts later bit assignments.
- A mask of `0` is valid and silences every track for that chunk.
- Activation is decided by each note's final post-time-warp onset:
  - Onsets in inactive chunks are omitted.
  - Active notes keep ringing only until the first later chunk where that track becomes inactive.
  - Adjacent active chunks stay continuous.
- Live playback, browser MIDI/WAV export, and CLI MIDI/WAV generation all use the same gating rules.
- The track strip darkens inactive chunks so the schedule stays visible.
- URL sharing accepts `?b=1+2+3+0` (or space-encoded values). The CLI accepts the same syntax via `--b "1 2 3 0"`.

## CLI and Automation

Build the TypeScript CLI with `yarn build:cli`, or run it directly through `tsx`
with `yarn cli`. Run `yarn cli --help` for the complete option list.

New project commands are `features`, `validate`, `resolve`, `render`, `stems`,
`bounce`, `sample` and `pack`. For example:

```sh
yarn cli render --project cli/fixtures/development-demo.json --output throw.wav --start 6 --end 8 --unit bars --cache-dir .render-cache
yarn cli stems --project cli/fixtures/development-demo.json --output stems --start 6 --end 8 --unit bars
```

The importable API is `cli/projectApi.ts` (compiled to
`dist-cli/cli/projectApi.js`). See the [API and routing guide](DEVELOPMENT_STUDIO.md).
All existing generation flags continue to work.

### MCP Server

The local [MCP server](MCP.md) lets compatible AI assistants inspect and edit
projects, render short previews, and export portable projects, MIDI, WAV and stems.
It uses the stable MCP v2 SDK and supports protocol revision `2026-07-28`, with
compatibility for older clients. Build with `yarn build:cli`, then configure your
MCP host to launch `node dist-cli/cli/mcp.js --workspace /path/to/projects`.
The [setup guide](MCP.md#build-and-connect) includes a complete host configuration.

### WAV Export

Build or run the TypeScript CLI directly:

```sh
yarn cli --format wav --output output.wav --preset preset.json
```

`--preset` accepts a single-preset export or a library export (using the selected
preset, or the first if that selection is unavailable). It replaces individual
generation parameters and forwards each track's `limiterGain` and nested
`waveshaper` settings; separate drive flags do not override the loaded preset.

For legacy single-track input, use `--limiter-gain <dB>` and `--waveshaper <json>`.
The latter must be a JSON object; unspecified fields use waveshaper defaults.
For example, in a shell that preserves single-quoted JSON arguments:

```sh
yarn cli --format wav --output shaped.wav --sequence "1 2 4 8" --limiter-gain 6 --waveshaper '{"enabled":true,"curve":"sine-fold","builtinParameters":{"sine-fold":{"k":3}},"inputDriveDb":6,"mix":75,"dcBlock":true}'
```

With `--tracks`, put `limiterGain` and `waveshaper` on each track object. The
generator field is `sequence`, mapped from a preset's `sequenceInput`:

```sh
yarn cli --format wav --output tracks.wav --tracks '[{"sequence":"1 2 4","limiterGain":3,"waveshaper":{"enabled":true,"curve":"custom","expression":"sin(k*x)","customParameters":[{"name":"k","value":3,"min":0.1,"max":12,"step":0.1}],"mix":50}}]'
```

An omitted per-track `limiterGain` or `waveshaper` inherits the top-level fallback.
A supplied waveshaper object is normalized with defaults, not deep-merged with
the top-level object. Omit both flags to leave the new effect off; the legacy tanh
stage still runs. These settings affect WAV audio only, not MIDI notes or timing.

Multi-track WAV rendering uses available CPU cores by default. Use `--threads 1` for
inline rendering or `--threads N` to set an explicit worker count. `--verbose` prints
separate render and WAV-encoding timings. Track results are mixed in source order, so
thread counts produce the same deterministic WAV bytes.

Workers and prepared project data are reused across tracks, including when running from TypeScript. Export mixes
results incrementally in track order with a bounded queue of at most two tracks per worker,
instead of retaining every track's full-song buffers. Long pieces still require
full-length audio buffers; use a smaller `--threads` value to reduce concurrent memory
use. Concurrency also respects an estimated buffer-memory budget (at most half of
available memory, capped at 1 GiB for the worker queue). The render timing includes mixing and reverb, not just track synthesis.

The WAV benchmark can capture reference files and compare later renders by hash and
decoded 24-bit PCM error:

```sh
yarn bench:wav --write-reference .wav-reference
yarn bench:wav --reference .wav-reference
```

Add `--long --threads 2` to include long filtered and twelve-track fixtures. Capture
references with the same `--long` selection before comparing. No sample-rate, bit-depth,
envelope-resolution, or synthesis-quality settings are reduced for speed.

Run `node cli/benchHotspots.mjs` for isolated peak-recovery and animated-oscillator
benchmarks that also assert exact numerical equivalence. Animated tonewheel voices
reuse harmonic samples rather than rebuilding full waveform tables each block.

### Browser WAV Export

The description below applies to legacy projects. Explicitly developed projects
run shared browser/native DSP in a worker, with matching scheduling and sample
assets; their ranges retain full causal warm-up. See
[rendering and caching](DEVELOPMENT_STUDIO.md#rendering-stems-and-caching).

Offline rendering uses Tone's original audio graph and 128-frame clock ticks,
yielding after about 8 ms of scheduling work to keep the UI responsive. Browsers
with native AudioParam cancel-and-hold support use Tone's native offline-context
constructor, avoiding the compatibility layer's repeated scans of automation
history. Other browsers retain the compatibility context. Overlapping notes of
the same pitch release their own allocated voices, including when time warping
puts their note endings in a different order. Progress checkpoints resume rendering
without waiting for animation frames, so a hidden tab cannot stall export on a missing
frame callback. Native audio rendering follows scheduling, then a worker encodes
24-bit WAV data with deterministic dither. Only one bounded PCM chunk (2 MiB for
stereo) is transferred at a time, keeping the source AudioBuffer intact. Browsers
that cannot run the worker fall back to the yielding main-thread encoder.

Choose **Cancel** in the WAV export progress dialog to stop an export without
downloading a file. You can start another export after cancellation completes.

Audio regressions can be checked with:

```sh
yarn node --import tsx --test --experimental-test-module-mocks cli/*.test.ts src/__tests__/*.test.ts
```

For the browser-specific clock equivalence and context-restoration checks, start
`yarn dev` and run this in the browser console on the local app:

```js
const checks = await import('/gaterunner/src/__tests__/offlineRender.browser.ts');
await checks.runNativeEffectChecks();
await checks.runNativeSynthesisChecks();
await checks.runNativeDrumChecks();
await checks.runReverbImpulseLifecycleChecks();
await checks.runVoiceFilterChecks();
await checks.runOfflineRenderChecks();
await checks.runOfflineSchedulingChecks();
await checks.runWarpedNoteChecks();
await checks.runPeriodicWavePreparationChecks();
await checks.runWavWorkerChecks();
await checks.runWaveshaperChecks(document.querySelector('#app').__vue_app__._instance.proxy);
await checks.runModulationChecks(document.querySelector('#app').__vue_app__._instance.proxy);
await checks.runPerformanceOptimizationChecks(document.querySelector('#app').__vue_app__._instance.proxy);
await checks.runFilterUpdatePerformanceChecks();
await checks.runFilterUpdateSoundChecks();
await checks.runIdleModulationChecks(document.querySelector('#app').__vue_app__._instance.proxy);
```

`node cli/profileBrowser.mjs` profiles a six-track animated wavetable project in
a disposable headless Chrome profile. It writes playback/export CPU profiles and
timings to `dist/browser-profile`. Set `CHROME_PATH` for another Chromium install,
`PROFILE_OUTPUT` to keep separate runs, or `PROFILE_BASELINE=1` to compare the
previous periodic-wave preparation and scheduling behavior. This benchmark does
not use your browser's saved projects.

Set `PROFILE_PROJECT=time-warp PROFILE_MODES=export` to profile a longer two-track
FM-warped preset with per-voice filter LFOs and no wavetable modulation. Results
include elapsed timestamps for the scheduling, native-rendering and encoding
progress phases.

Run `node cli/profileBrowser.mjs runNativeEffectChecks runNativeSynthesisChecks runNativeDrumChecks runReverbImpulseLifecycleChecks`
to compare native DSP against the browser nodes in that disposable profile.
Set `PROFILE_MODES=steady` to measure sustained playback after warmup (excluded
from both timing and CPU sampling), and
`PROFILE_POLL_BASELINE=1` to compare against the former 200 ms realtime polling.
Realtime playback now polls every 10 ms while retaining its 400 ms note lookahead;
these are configured separately because Tone's lookahead setter changes both.

## Developer Guide

### Additive modulation

Open the **Modulation** tab on an additive or Partial Bank track. Add any number of named
envelopes and LFOs, then add routes from sources to destinations. Source editors
collapse individually, so a large patch can stay compact. Sources and routes can
be bypassed or removed; removing a source also removes its routes.

The same tab gathers the amp, pitch, and filter envelopes; filter, tremolo,
vibrato, chorus, flanger, and phaser LFOs; wavetable vector LFOs; and the selected
engine's resonator or choir motion. Fixed sources show their destination and
status in compact, collapsible editors. Each drum lane's decays, pitch sweeps,
and filter envelopes remain in **Drum Sounds**. Effect mix
and tone controls stay in their effect tabs; wavetable axes and configurations
stay in Generator. Existing patches, routing, and audio behavior are preserved.

- Spectral destinations: **tilt** (dB/octave), **contrast**, **odd/even balance**
  (dB), **harmonic count**, and **mapping exponent**. Routes offset the existing
  generator controls and respect their bounds. For example, an LFO routed to
  tilt with amount `6` moves a base tilt of `-6` between `-12` and `0` dB/octave.
  Mapping exponent affects sequence/binary sources using Power mapping.
  Contrast and odd/even shaping also work on procedural and tonewheel spectra.
  Harmonic count is rounded to whole harmonics; increasing it reveals partials
  supplied by the source, while tonewheel count limits its existing drawbar spectrum
  from an eight-harmonic base. Odd/even balance leaves fractional drawbars unchanged.
- Other destinations: pitch (semitones), level (dB), pan, filter cutoff (semitones),
  filter resonance (Q), and filter gain (dB). Enable the voice filter for filter
  routes; filter gain applies to shelf and peaking filters.
- Each source can drive multiple destinations. Multiple routes to a destination
  add together, including negative amounts, before limits are applied. Existing
  pitch/filter envelopes and filter LFOs continue to work alongside the matrix.
- Envelopes have attack, decay, sustain, release, and curve controls. They belong
  to individual voices and hold through mono legato. Release starts from the
  current envelope level; the amp envelope still determines how long a note sounds.
- LFOs offer seven shapes, Hz or tempo sync, initial phase, bipolar/unipolar
  output, and voice-attack, song-start, or free-running timing. Free-running phase
  uses the audio context clock (export starts at zero).
- Panning preserves the original center level. Modulation affects the additive
  voice before track effects; the separate breath-noise layer is unaffected.

The optional `modulation` track field contains `sources` and `routes` arrays and
round-trips through presets and CLI preset/track JSON. Older patches
default to an empty matrix. There is no fixed source or route count ceiling;
processing cost grows with active routes and sounding voices. Browser automation
uses a 200 Hz control clock with interpolated ramps; native WAV rendering evaluates
the same source functions at sample rate. Spectral coefficients use interpolated
200 Hz updates in both renderers. Browser spectral motion uses independently
automated, band-limited partials per voice; it survives offline rendering and
does not overwrite other notes' envelopes. Active spectral routes cost more CPU
as harmonic count, polyphony, and unison increase. Mixed wavetable sources receive
the spectral transforms before blending, alongside their existing vector LFOs.
Fast corners can differ slightly between renderers.

The shared model, validation, destination metadata, and source evaluator live in
`src/audio/modulation.ts`. To extend the matrix, add a destination there and its
browser/native adapters in `src/audio/voiceModulation.ts` and `cli/generate.ts`.
Spectral transforms are shared in `src/audio/spectralModulation.ts`, with browser
partial automation in `src/audio/spectralVoice.ts` and native sampling in
`cli/spectralOscillator.ts`.
The editor reads destination names, units, limits, and increments from the registry.
Sources use stable IDs rather than array positions. Only enabled, connected sources
are evaluated, and an empty matrix allocates no additional browser audio graph.

### Project Layout

| Path | Responsibility |
| :--- | :--- |
| `src/App.vue` | Application state, live transport scheduling, and browser audio graph wiring |
| `src/components/` | Vue and Vuetify controls, editors, dialogs, and track views |
| `src/audio/` | Synthesis, effects, modulation, rendering, and WAV utilities |
| `src/domain/` | Music-domain behavior shared by UI features |
| `src/help/`, `HELP.md` | Shared help content, search, and generated user manual |
| `src/presets.ts` | Preset defaults, cloning, normalization, migration, and URL state |
| `cli/` | MIDI/WAV command-line entry points, native renderer, workers, and benchmarks |
| `src/__tests__/`, `cli/*.test.ts` | Browser-engine and CLI behavior tests |
| `docs/` | Production web build used by GitHub Pages |

The browser uses Vue 3, Vuetify, Tone.js, and `@tonejs/midi`. The CLI is TypeScript
executed with `tsx` during development and compiled with `tsc` for distribution.
Shared scheduling, distortion, activation, and synthesis definitions should remain
the source of truth when behavior must match between browser and CLI output.

### Common Commands

| Command | Purpose |
| :--- | :--- |
| `yarn dev` | Start the Vite development server on port 3000 |
| `yarn type-check` | Run `vue-tsc` across the application |
| `yarn node --import tsx --test --experimental-test-module-mocks cli/*.test.ts src/__tests__/*.test.ts` | Run Node-compatible tests |
| `yarn build` | Type-check and create the production browser build |
| `yarn build:cli` | Compile the CLI to `dist-cli/` |
| `yarn help:generate` / `yarn help:check` | Regenerate the user manual / check it matches in-app help |
| `yarn test:help-browser` | Check help navigation and desktop/mobile layouts in isolated Chrome |
| `yarn bench:wav` | Run the WAV renderer benchmark |

### Browser Audio Checks

Some offline-render checks require browser Web Audio APIs. Start `yarn dev`, open
the local application, and run the browser-check snippet from the
[Browser WAV Export](#browser-wav-export) section in DevTools. These checks cover
clock equivalence, modulation, voice filtering, and audio-context restoration.

## Contributing

Contributions should keep browser playback, browser export, and CLI output aligned
where they share a documented behavior.

1. Fork the repository, create a focused branch, and install dependencies with
  `corepack enable` followed by `yarn install`.
2. Make the smallest change that solves the issue. Reuse the shared modules in
  `src/audio/`, `src/domain/`, and `src/trackActivation.ts` when behavior crosses
  browser and CLI boundaries.
3. Add or update a nearby test. Use `src/__tests__/` for shared/browser-engine logic
  and `cli/*.test.ts` for native CLI behavior.
4. Update `src/help/content.ts` and run `yarn help:generate` when user-facing behavior
   changes. Update this README for changed CLI options, export contracts or compatibility
   guarantees. [Help maintenance](HELP_MAINTENANCE.md) lists the source checks.
5. Run the checks below before opening a pull request.

```sh
yarn type-check
yarn node --import tsx --test --experimental-test-module-mocks cli/*.test.ts src/__tests__/*.test.ts
yarn build
```

For audio-rendering changes, also run the applicable browser audio checks. If a CLI
WAV change is intentional, capture a benchmark reference with
`yarn bench:wav --write-reference .wav-reference` and describe the expected audio or
hash difference in the pull request.

A useful pull request includes the problem being solved, the observable behavior
before and after the change, the checks that were run, and any preset, MIDI, WAV, or
backward-compatibility impact.

## License

See [LICENSE](LICENSE) for the project's license terms.
