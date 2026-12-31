# Automation lanes · 2026.12.31

## Goal and baseline

A musician should be able to pick Level, draw a fade, compare it with a cutoff sweep and correct a beat without opening a table. The old editor already supports dragging individual points, but it always creates cutoff first, separates the time ranges, hides interpolation in menus and draws a flat tail even when the curve loops.

## Implementation sequence

1. **Reuse the project contract.** Keep Automation, its absolute beat/value pairs, target IDs, clock, optional drum lane, loop and interpolation. Use the parameter registry for units, limits, options and bus restrictions. Start a lane at its current legal base value, falling back to a legal option or clamped value. Preserve order because later curves take precedence. Leave development opt-in and keep snapshots and locks intact.
2. **Group lanes in DevelopmentPanel.** Mount an AutomationLanes instance per track or return. Choose the control before adding. Share the beat range, zoom, half-screen paging, fit and snap across sibling lanes. Keep view state outside project data. Separate song beats from beats relative to each attack in the labels. Give each lane a stable color and a collapse control with a miniature curve.
3. **Draw the actual envelope.** Reuse the SVG linear, cubic smoothstep and stepped paths. Align the plot insets, derive ticks from visible beat span and pixel width, and retain the true parameter scale. Distinguish the editable span from repeated playback. Limit repeated geometry on extreme zoom-outs. Display pointer beat and value with units. Keep exact fields and an expandable point list for precision and imported data repair.
4. **Add direct tools.** Point mode inserts, selects and drags. Pencil replaces only the swept interval, interpolating missed grid samples in either direction. Erase removes handles. Use pointer capture for mouse, touch and pen. Keep a private preview until release, then emit once through the normal project update. Escape, cancellation or draft replacement discards the preview. Maintain bounded lane-local point undo and redo. Clear stale history on external point or target replacement.
5. **Keep the editing surface accessible.** Label tools, show pressed state, retain focusable handles, arrow nudging, Shift acceleration, Delete and exact inputs. Wrap controls on narrow screens. Provide explicit buttons for navigation and history. Do not intercept native text editing shortcuts.
6. **Ship and verify.** Bump both package manifests, update the tutorial and in-app reference, regenerate HELP.md and build the tracked Pages app. Run type checking, domain tests, full tests and the isolated browser check.

## Acceptance checks

- Add a level or discrete lane directly. The first does not inherit cutoff values and the second only offers Step. Bus targets cannot use note time.
- Zoom, page, fit, collapse and hover without changing a preset or stopping playback. Aligned beat positions remain aligned at phone and desktop widths.
- Draw across existing points, reverse direction, release and undo. Preserve untouched points and exact off-grid values. A cancelled drag leaves the draft unchanged. No transient audio graph rebuilds during a stroke.
- Check loop boundaries against the playback evaluator. Distinguish repeated segments from handles. A one-point curve holds its value.
- Check return editing, a preset round trip, switching tracks, keyboard and touch input. Reopen the saved draft with the same automation order and values.

## Scope

The graph shows the lane before snapshots, competing lanes, locks and modulation are combined. No audio engine changes, transport recording, per-segment interpolation or preset migration are required. Point history is editor-local and is discarded on unmount.
