<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchPostEffect } from 'vue';
import type { PresetTrackData } from '../presets';
import { getNoteDurationSteps, getStepDurations } from '../audio/stepDurations';
import { drumVoiceLabel } from '../domain/rhythmTrack';
import { editableSequence, toggleSequenceCell } from '../domain/sequenceEditor';

const props = defineProps<{ track: PresetTrackData; scale?: number[]; patternId: string; workspaceMode: string }>();
const emit = defineEmits<{ change: [sequence: string] }>();

const gutter = 96;
const rulerHeight = 24;
const zoomLevels = [0.5, 0.75, 1, 1.5, 2, 3];
const defaultZoom = zoomLevels.indexOf(1);
const zoom = ref(defaultZoom);
const fit = ref(false);
const touchLayout = ref(false);
const viewport = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const viewportWidth = ref(0);
const scrollLeft = ref(0);
const scrollTop = ref(0);
const viewportHeight = ref(0);
const cursor = ref<{ step: number; row: number }>();
const rhythmic = computed(() => props.track.trackKind === 'rhythmic');
const values = computed(() => editableSequence(props.track.sequenceInput, rhythmic.value));
const bits = computed(() => rhythmic.value ? props.track.drumVelocityBits : 1);
const count = computed(() => values.value?.length ?? 0);
const rowCount = computed(() => rhythmic.value ? props.track.drumLanes.length : Math.min(53, props.scale?.length ?? 16));
const rows = computed(() => Array.from({ length: rowCount.value }, (_, index) => {
  const row = rowCount.value - 1 - index;
  return { row, label: label(row), mask: ((1n << BigInt(bits.value)) - 1n) << BigInt(row * bits.value) };
}));
const noteGates = computed(() => {
  const masks = values.value;
  if (rhythmic.value || !masks?.length || !rowCount.value) return [];
  const pitchMask = (1n << BigInt(rowCount.value)) - 1n;
  const durations = getStepDurations(masks, mask => (mask & pitchMask) !== 0n);
  const { lengthFactor, lengthOffset } = props.track;
  const gates: { step: number; end: number; mask: bigint }[] = [];
  masks.forEach((mask, step) => {
    if ((mask & pitchMask) === 0n) return;
    const end = step + getNoteDurationSteps(durations[step], lengthFactor, lengthOffset);
    gates.push({ step, end, mask });
  });
  return gates;
});
const timelineSteps = computed(() => noteGates.value.reduce((end, gate) => Math.max(end, gate.end), count.value));
const defaultWidth = computed(() => touchLayout.value ? 36 : 24);
const rowHeight = computed(() => touchLayout.value ? 36 : 22);
const bodyWidth = computed(() => Math.max(0, viewportWidth.value - gutter));
const fitWidth = computed(() => Math.min(defaultWidth.value * zoomLevels[zoomLevels.length - 1],
  bodyWidth.value / Math.max(1, timelineSteps.value)));
const overview = computed(() => fit.value && bodyWidth.value > 0 && fitWidth.value < (touchLayout.value ? 24 : 12));
const minZoom = computed(() => touchLayout.value ? 1 : 0);
const stepWidth = computed(() => fit.value && fitWidth.value > 0
  ? fitWidth.value : defaultWidth.value * zoomLevels[Math.max(zoom.value, minZoom.value)]);
const timelineWidth = computed(() => fit.value && fitWidth.value * timelineSteps.value >= bodyWidth.value - 0.01
  ? bodyWidth.value : stepWidth.value * timelineSteps.value);
const zoomPercent = computed(() => Math.round(stepWidth.value / defaultWidth.value * 100));
const firstStep = computed(() => Math.max(0, Math.floor(scrollLeft.value / stepWidth.value) - 2));
const endStep = computed(() => Math.min(count.value, Math.ceil((scrollLeft.value + bodyWidth.value) / stepWidth.value) + 2));
const steps = computed(() => overview.value ? [] : Array.from(
  { length: Math.max(0, endStep.value - firstStep.value) }, (_, i) => firstStep.value + i,
));
const visibleRowGates = computed(() => {
  const gates = noteGates.value.filter(gate => gate.step < endStep.value && gate.end >= firstStep.value);
  return rows.value.map(({ mask }) => gates.filter(gate => (gate.mask & mask) !== 0n));
});
const beat = computed(() => Math.max(1, props.track.denominator));
const labelWidth = computed(() => String(count.value).length * 7 + 6);
const rulerStride = computed(() => Math.max(1, Math.ceil(labelWidth.value / stepWidth.value)));
const overviewLabels = computed(() => Array.from(
  { length: Math.ceil(count.value / rulerStride.value) }, (_, i) => i * rulerStride.value,
));
const tabStop = computed(() => {
  if (overview.value || !rowCount.value || !bodyWidth.value || scrollLeft.value >= count.value * stepWidth.value) return undefined;
  return visibleCell(cursor.value);
});

const media = window.matchMedia('(pointer: coarse), (max-width: 900px)');
let observer: ResizeObserver | undefined;
let scrollFrame = 0;
let resetPending = true;
let pointerAnchor: number | undefined;
const savedLayoutScroll = new Map<string, { left: number; top: number }>();
let layoutScrollTarget: { left: number; top: number } | undefined;

function label(row: number) {
  if (rhythmic.value) return drumVoiceLabel(props.track.drumLanes[row].voiceId);
  const midi = props.scale?.[row];
  return midi === undefined ? `Bit ${row}` : `${['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi % 12]}${Math.floor(midi / 12) - 1}`;
}

function toggle(step: number, row: number) {
  if (values.value && !overview.value) emit('change', toggleSequenceCell(values.value, step, row, bits.value));
}

function extend(duplicate: boolean) {
  if (!values.value) return;
  emit('change', duplicate ? [...values.value, ...values.value].join(' ') : [...values.value, ...Array<bigint>(16).fill(0n)].join(' '));
}

function measure() {
  const el = viewport.value;
  if (!el?.clientWidth || !el.clientHeight) return;
  if (resetPending) {
    resetPending = false;
    el.scrollLeft = 0;
    el.scrollTop = el.scrollHeight;
  } else if (layoutScrollTarget) {
    el.scrollLeft = layoutScrollTarget.left;
    el.scrollTop = layoutScrollTarget.top;
  }
  layoutScrollTarget = undefined;
  viewportWidth.value = el.clientWidth;
  viewportHeight.value = el.clientHeight;
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && el.contains(focused) && focused.matches('.note-cell')) {
    const step = Number(focused.dataset.step);
    const first = Math.floor(el.scrollLeft / stepWidth.value) - 2;
    const end = Math.ceil((el.scrollLeft + bodyWidth.value) / stepWidth.value) + 2;
    if (step < first || step >= end || step >= count.value || Number(focused.dataset.row) >= rowCount.value) {
      el.focus({ preventScroll: true });
    }
  }
  scrollLeft.value = el.scrollLeft;
  scrollTop.value = el.scrollTop;
}

function queueMeasure() {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    measure();
  });
}

function updateMedia() {
  touchLayout.value = media.matches;
  queueMeasure();
}

onMounted(() => {
  updateMedia();
  media.addEventListener('change', updateMedia);
  observer = new ResizeObserver(queueMeasure);
  if (viewport.value) observer.observe(viewport.value);
});
watch(viewport, (el, previous) => {
  if (previous) observer?.unobserve(previous);
  if (el) observer?.observe(el);
  resetPending = true;
  queueMeasure();
}, { flush: 'post' });
watch([() => props.track.id, () => props.patternId], () => {
  cursor.value = undefined;
  savedLayoutScroll.clear();
  layoutScrollTarget = undefined;
  resetPending = true;
  queueMeasure();
}, { flush: 'post' });
watch(() => props.workspaceMode, (mode, previous) => {
  // A larger viewport can clamp the scroll offsets. Save them before the layout changes.
  if (previous !== 'overview' && viewportWidth.value && !resetPending) {
    layoutScrollTarget = { left: scrollLeft.value, top: scrollTop.value };
    savedLayoutScroll.set(previous, layoutScrollTarget);
  }
  if (mode !== 'overview') {
    layoutScrollTarget = savedLayoutScroll.get(mode) ?? layoutScrollTarget;
    queueMeasure();
  }
});
watch([count, rowCount], queueMeasure, { flush: 'post' });
onBeforeUnmount(() => {
  media.removeEventListener('change', updateMedia);
  observer?.disconnect();
  cancelAnimationFrame(scrollFrame);
});

function visibleCell(cell = { step: 0, row: 0 }) {
  const first = Math.floor(scrollLeft.value / stepWidth.value);
  const last = Math.min(count.value - 1, Math.ceil((scrollLeft.value + bodyWidth.value) / stepWidth.value) - 1);
  const topRow = rowCount.value - 1 - Math.floor(scrollTop.value / rowHeight.value);
  const bottomRow = rowCount.value - Math.ceil((scrollTop.value + viewportHeight.value - rulerHeight) / rowHeight.value);
  return {
    step: Math.min(last, Math.max(first, cell.step)),
    row: Math.min(Math.max(0, topRow), Math.max(0, bottomRow, cell.row)),
  };
}

async function focusCell(step: number, row: number) {
  const el = viewport.value;
  if (!el) return;
  cursor.value = { step, row };
  const x = step * stepWidth.value;
  const y = (rowCount.value - 1 - row) * rowHeight.value;
  if (x < el.scrollLeft) el.scrollLeft = x;
  else if (x + stepWidth.value > el.scrollLeft + bodyWidth.value) el.scrollLeft = Math.ceil(x + stepWidth.value - bodyWidth.value);
  if (y < el.scrollTop) el.scrollTop = y;
  else if (y + rowHeight.value > el.scrollTop + el.clientHeight - rulerHeight) {
    el.scrollTop = y + rowHeight.value - el.clientHeight + rulerHeight;
  }
  measure();
  await nextTick();
  el.querySelector<HTMLButtonElement>(`.note-cell[data-step="${step}"][data-row="${row}"]`)?.focus({ preventScroll: true });
}

function handleKeys(event: KeyboardEvent) {
  if (overview.value || !rowCount.value || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target === viewport.value && (event.key === ' ' || event.key === 'Enter') && tabStop.value) {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) {
      const { step, row } = tabStop.value;
      toggle(step, row);
      void focusCell(step, row);
    }
    return;
  }
  const offsets: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
  };
  const offset = offsets[event.key];
  if (!offset) return;
  const fromCell = event.target instanceof HTMLElement && event.target.matches('.note-cell');
  const cell = (fromCell ? cursor.value : tabStop.value) ?? visibleCell();
  event.preventDefault();
  const step = Math.max(0, Math.min(count.value - 1, cell.step + offset[0]));
  const row = Math.max(0, Math.min(rowCount.value - 1, cell.row + offset[1]));
  void focusCell(step, row);
}

function captureAnchor() {
  const active = document.activeElement;
  pointerAnchor = undefined;
  if (!(active instanceof HTMLElement) || !active.matches('.note-cell') || !viewport.value?.contains(active)) return;
  const { step, row } = active.dataset;
  const cell = visibleCell({ step: Number(step), row: Number(row) });
  if (cell.step === Number(step) && cell.row === Number(row)) {
    pointerAnchor = Math.max(0, Math.min(bodyWidth.value, (cell.step + 0.5) * stepWidth.value - scrollLeft.value));
  }
}

async function changeZoom(mode: number | 'fit', overviewStep?: number) {
  const el = viewport.value;
  if (!el) return;
  const offset = pointerAnchor ?? Math.min(bodyWidth.value, timelineWidth.value) / 2;
  pointerAnchor = undefined;
  const anchor = overviewStep ?? (el.scrollLeft + offset) / stepWidth.value;
  const top = el.scrollTop;
  fit.value = mode === 'fit';
  if (typeof mode === 'number') zoom.value = mode;
  await nextTick();
  const clientBodyWidth = Math.max(0, el.clientWidth - gutter);
  // The horizontal scrollbar can change the vertical scrollbar and usable width.
  viewportWidth.value = el.clientWidth;
  await nextTick();
  el.scrollLeft = anchor * stepWidth.value - (overviewStep === undefined ? offset : clientBodyWidth / 2);
  el.scrollTop = top;
  measure();
}

function nudgeZoom(direction: -1 | 1) {
  const current = stepWidth.value / defaultWidth.value;
  const next = direction > 0 ? zoomLevels.findIndex(level => level > current + 0.001)
    : zoomLevels.filter(level => level < current - 0.001).length - 1;
  if (next >= minZoom.value) void changeZoom(next);
}

async function openOverview(event: MouseEvent) {
  const plot = event.currentTarget as HTMLElement;
  const bounds = plot.getBoundingClientRect();
  const step = event.detail ? Math.floor((event.clientX - bounds.left) / stepWidth.value) : Math.floor(count.value / 2);
  const row = event.detail ? rowCount.value - 1 - Math.floor((event.clientY - bounds.top) / rowHeight.value) : 0;
  const target = Math.max(0, Math.min(count.value - 1, step));
  await changeZoom(defaultZoom, target + 0.5);
  if (rowCount.value) await focusCell(target, Math.max(0, Math.min(rowCount.value - 1, row)));
}

watchPostEffect(() => {
  const plot = canvas.value;
  const masks = values.value;
  const width = Math.round(timelineWidth.value);
  const height = rowHeight.value * rowCount.value;
  if (!plot || !masks || width < 1 || height < 1) return;
  const ctx = plot.getContext('2d');
  if (!ctx) return;
  plot.width = width;
  plot.height = height;
  const styles = getComputedStyle(plot);
  ctx.fillStyle = '#30353b';
  const pixelsPerStep = width / timelineSteps.value;
  const beatPixels = beat.value * pixelsPerStep;
  const beatStride = beatPixels * Math.max(1, Math.ceil(8 / beatPixels));
  for (let x = 0; x < masks.length * pixelsPerStep; x += beatStride) ctx.fillRect(Math.floor(x), 0, 1, height);
  ctx.fillStyle = styles.getPropertyValue(rhythmic.value ? '--indicator-orange' : '--indicator-teal').trim();
  if (!rhythmic.value) {
    for (const gate of noteGates.value) {
      const start = Math.floor(gate.step * pixelsPerStep);
      const length = Math.max(1, Math.ceil(gate.end * pixelsPerStep) - start);
      rows.value.forEach(({ mask }, index) => {
        if (gate.mask & mask) ctx.fillRect(start, index * rowHeight.value + 4, length, rowHeight.value - 8);
      });
    }
    return;
  }
  const buckets = Array<bigint>(width).fill(0n);
  for (let step = 0; step < masks.length; step++) {
    const bucket = Math.floor(step / masks.length * width);
    buckets[bucket] |= masks[step];
  }
  rows.value.forEach(({ mask }, index) => {
    for (let x = 0; x < width; x++) {
      if (buckets[x] & mask) ctx.fillRect(x, index * rowHeight.value + 4, 1, rowHeight.value - 8);
    }
  });
});
</script>

<template>
  <div class="sequence-grid" :style="{ '--lane-width': gutter + 'px', '--row-height': rowHeight + 'px', '--ruler-height': rulerHeight + 'px' }">
    <div class="sequence-grid-toolbar">
      <span class="eyebrow">{{ rhythmic ? 'Drum sequencer' : 'Note sequencer' }}</span>
      <div class="grid-tools" role="group" aria-label="Time zoom" @pointerdown="captureAnchor" @pointercancel="pointerAnchor = undefined">
        <button type="button" aria-label="Zoom out in time" :disabled="!count || stepWidth <= defaultWidth * zoomLevels[minZoom]" @click="nudgeZoom(-1)">−</button>
        <button type="button" aria-label="Reset time zoom to 100%" :title="'Reset zoom (' + zoomPercent + '%)'" :disabled="!count" @click="changeZoom(defaultZoom)">{{ zoomPercent }}%</button>
        <button type="button" aria-label="Zoom in in time" :disabled="!count || stepWidth >= defaultWidth * zoomLevels[zoomLevels.length - 1]" @click="nudgeZoom(1)">+</button>
        <button type="button" :aria-pressed="fit" :disabled="!count" @click="changeZoom('fit')">Fit sequence</button>
      </div>
      <div class="grid-tools grid-length">
        <button type="button" :disabled="!values" @click="extend(false)">+ 16 steps</button>
        <button type="button" :disabled="!count || !values" @click="extend(true)">Double</button>
      </div>
      <span v-if="overview" class="overview-hint">Select a position to zoom in and edit.</span>
    </div>
    <p v-if="!values" class="grid-message">This sequence uses values outside the visual editor. Edit the integer sequence field above.</p>
    <p v-else-if="!count" class="grid-message">An empty pattern. Add 16 steps, then draw your notes.</p>
    <div v-else ref="viewport" class="sequence-grid-scroll"
      role="group" :aria-label="rhythmic ? 'Drum step editor' : 'Note step editor'"
      :tabindex="tabStop || overview ? -1 : 0" @scroll.passive="queueMeasure" @keydown="handleKeys"
    >
      <div class="note-grid" :style="{ width: gutter + timelineWidth + 'px', '--step-width': stepWidth + 'px', '--first-step-offset': firstStep * stepWidth + 'px' }">
        <div class="grid-row grid-ruler">
          <span class="note-key">STEP</span>
          <div v-if="overview" class="overview-ruler" aria-hidden="true">
            <span v-for="step in overviewLabels" :key="step" :style="{ left: step * stepWidth + 'px' }">{{ step + 1 }}</span>
          </div>
          <div v-else class="step-strip" aria-hidden="true">
            <span v-for="step in steps" :key="step" class="step-number"
              :class="{ downbeat: step % beat === 0 }" :data-step="step"
            >{{ step % rulerStride === 0 ? step + 1 : '' }}</span>
          </div>
        </div>
        <button v-if="overview && rowCount" type="button" class="overview-plot"
          aria-label="Sequence overview. Activate to zoom in and edit." @click="openOverview"
        ><canvas ref="canvas" /></button>
        <div v-for="({ row, label: rowLabel, mask }, index) in rows" :key="row" class="grid-row">
          <span class="note-key" :title="rowLabel">{{ rowLabel }}</span>
          <div v-if="!overview" class="step-strip">
            <button v-for="step in steps" :key="step" type="button" class="note-cell"
              :class="{ downbeat: step % beat === 0, drum: rhythmic }"
              :data-step="step" :data-row="row"
              :aria-label="`${rowLabel}, step ${step + 1}`"
              :aria-pressed="Boolean(values[step] & mask)"
              :tabindex="tabStop?.step === step && tabStop.row === row ? 0 : -1"
              @focus="cursor = { step, row }" @click="toggle(step, row)"
            ><span v-if="rhythmic" /></button>
          </div>
          <div v-if="!overview && !rhythmic" class="note-gates" aria-hidden="true">
            <span v-for="{ step, end } in visibleRowGates[index]" :key="step" class="note-gate" :data-step="step"
              :style="{ left: step * stepWidth + 'px', width: (end - step) * stepWidth + 'px' }" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sequence-grid {
  min-width: 0;
  margin-bottom: 18px;
  border: 1px solid var(--panel-border-soft);
  border-radius: 5px;
  overflow: hidden;
}

.sequence-grid-toolbar {
  display: flex;
  align-items: center;
  gap: 6px 12px;
  padding: 9px 12px;
  background: var(--panel-raised);
  flex-wrap: wrap;
}

.eyebrow {
  color: var(--instrument-text);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .08em;
  text-transform: uppercase;
}

.grid-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.grid-length {
  margin-inline-start: auto;
}

.overview-hint {
  flex-basis: 100%;
  color: var(--instrument-muted);
  font-size: 11px;
}

button {
  font: inherit;
  font-size: 11px;
  color: var(--instrument-text);
  cursor: pointer;
}

.grid-tools button {
  padding: 3px 7px;
  min-width: 28px;
  background: var(--panel-deep);
  border: 1px solid var(--panel-border-soft);
  border-radius: 3px;
}

.grid-tools button[aria-pressed="true"] {
  border-color: var(--indicator-teal);
}

button:disabled {
  opacity: .35;
  cursor: default;
}

button:focus-visible, .sequence-grid-scroll:focus-visible {
  outline: 2px solid var(--indicator-amber);
  outline-offset: -2px;
}

.sequence-grid-scroll {
  overflow: auto;
  max-block-size: var(--sequence-grid-max-height, min(calc(8 * var(--row-height) + var(--ruler-height) + 16px), max(110px, 40dvh)));
  background: #15181c;
  touch-action: pan-x pan-y pinch-zoom;
  overflow-anchor: none;
}

.note-grid {
  position: relative;
  min-width: 100%;
}

.grid-row {
  position: relative;
  display: flex;
  height: var(--row-height);
}

.grid-ruler {
  position: sticky;
  top: 0;
  z-index: 3;
  height: var(--ruler-height);
  background: #15181c;
}

.note-key {
  position: sticky;
  left: 0;
  z-index: 2;
  flex: 0 0 var(--lane-width);
  padding: 0 8px;
  color: #c0c7cf;
  background: #252a30;
  font: 10px/var(--row-height) var(--font-mono);
  border-right: 1px solid #424950;
  border-bottom: 1px solid #33383e;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grid-ruler .note-key {
  line-height: var(--ruler-height);
}

.step-strip {
  display: flex;
  margin-left: var(--first-step-offset);
}

.step-number, .note-cell {
  flex: 0 0 var(--step-width);
  width: var(--step-width);
  min-width: 0;
}

.step-number {
  overflow: hidden;
  white-space: nowrap;
  text-align: center;
  color: #aab2bd;
  font: 10px/var(--ruler-height) var(--font-mono);
  border-right: 1px solid #30353b;
}

.step-number.downbeat {
  color: #d6dbe1;
}

.note-cell {
  border-right: 1px solid #2c3138;
  border-bottom: 1px solid #2c3138;
  padding: 3px 2px;
}

.note-cell.downbeat {
  border-left: 1px solid #424952;
  background: #1d2229;
}

.note-cell:hover {
  background: #303b40;
}

.note-cell span {
  display: block;
  height: 100%;
  border-radius: 2px;
}

.note-gates {
  position: absolute;
  inset: 0 0 0 var(--lane-width);
  overflow: clip;
  pointer-events: none;
}

.note-gate {
  position: absolute;
  top: 3px;
  bottom: 4px;
  min-width: 1px;
  border-radius: 2px;
  background: var(--indicator-teal);
  box-shadow: inset 1px 1px #ffffff35;
}

.note-cell.drum[aria-pressed="true"] span {
  background: var(--indicator-orange);
  box-shadow: inset 0 1px #ffffff35;
}

.overview-plot {
  position: absolute;
  z-index: 1;
  inset: var(--ruler-height) 0 0 var(--lane-width);
  cursor: zoom-in;
  background: repeating-linear-gradient(to bottom, #15181c 0 calc(var(--row-height) - 1px), #2c3138 0 var(--row-height));
}

.overview-plot canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.overview-ruler {
  position: relative;
  flex: 1;
  overflow: hidden;
  color: #aab2bd;
  font: 10px/var(--ruler-height) var(--font-mono);
}

.overview-ruler span {
  position: absolute;
}

.grid-message {
  margin: 16px;
  color: var(--instrument-muted);
  font-size: 12px;
}

@media (pointer: coarse), (max-width: 900px) {
  .grid-tools button {
    min-height: 44px;
    min-width: 44px;
  }
}
</style>
