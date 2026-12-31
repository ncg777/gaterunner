<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import type { Automation, ControlPoint, ControlValue, ParameterDefinition } from '../domain/development';
import { beatGrid, clamp, copyCurve, curveError, curvePath, editPoint, loopPreview, pencilStroke,
  pointFromPosition, pointPosition, retargetCurve, valueBounds, type BeatRange } from '../domain/automationEditor';

const props = defineProps<{
  curve: Automation; definitions: Record<string, ParameterDefinition>; baseValue: (key: string) => ControlValue;
  targets: {title: string; value: string}[]; lanes?: {title: string; value: number}[];
  context: string; range: BeatRange; snap: number; meter: number;
}>();
const emit = defineEmits<{ change: [curve: Automation]; extend: [end: number]; remove: [] }>();
const definition = computed(() => props.definitions[props.curve.target]);
const local = ref(copyCurve(props.curve)), selected = ref(-1);
const folded = ref(false), cursor = ref<ControlPoint>();
const tools = ['Point', 'Pencil', 'Erase'] as const;
const tool = ref<typeof tools[number]>('Point');
const shapes = ['linear', 'smooth', 'step'] as const;
const pathId = 'envelope-' + useId();
const past = ref<ControlPoint[][]>([]), future = ref<ControlPoint[][]>([]);
const error = ref(''), tableOpen = ref(false), svg = ref<SVGSVGElement>();
const width = ref(800), height = 192;
const observer = new ResizeObserver(() => { if (svg.value) width.value = Math.max(60, svg.value.clientWidth - 110); });
onMounted(() => { if (svg.value) observer.observe(svg.value); });
onBeforeUnmount(() => observer.disconnect());

let gesture: { pointer: number; original: Automation; index: number; last: ControlPoint; selection: number } | undefined;
const diagnostic = computed(() => curveError(local.value, definition.value));
const point = computed(() => local.value.points[selected.value]);
const path = computed(() => definition.value ? curvePath(local.value, definition.value, props.range, width.value, height) : '');
const visiblePoints = computed(() => local.value.points.map((p, index) => ({ ...p, index,
  position: definition.value ? pointPosition(p, definition.value, props.range) : { x: NaN, y: NaN } }))
  .filter(p => p.position.x >= 0 && p.position.x <= 1 && Number.isFinite(p.position.y) && p.position.y >= 0 && p.position.y <= 1));
const yTicks = computed(() => {
  if (!definition.value) return [];
  const def = definition.value, [min, max] = valueBounds(def);
  return def.options ? def.options.map((value, index) => ({ value: String(value), y: (1 - index / (max - min)) * height }))
    : Array.from({ length: 5 }, (_, i) => ({ value: format(min + (max - min) * i / 4), y: height - i * height / 4 }));
});

const xTicks = computed(() => beatGrid(props.range, width.value, props.snap, props.meter));
const repeats = computed(() => !diagnostic.value && loopPreview(local.value, props.range, width.value));
const crosshair = computed(() => cursor.value && definition.value && pointPosition(cursor.value, definition.value, props.range));
function format(value: number) { return Number(value.toPrecision(5)).toString(); }
function cancel() {
  if (gesture) {
    local.value = gesture.original;
    selected.value = gesture.selection;
    gesture = undefined;
  }
  cursor.value = undefined;
  error.value = '';
}
function samePoints(a: ControlPoint[], b: ControlPoint[]) {
  return a.length === b.length && a.every((p, i) => p.beat === b[i].beat && p.value === b[i].value);
}
watch(() => props.curve, value => {
  cancel();
  if (value.target !== local.value.target || !samePoints(value.points, local.value.points)) {
    past.value = []; future.value = []; selected.value = -1;
  }
  local.value = copyCurve(value);
});
watch(() => [props.context, props.range, props.snap, tool.value], cancel);
function commit(next: Automation, original = local.value) {
  if (samePoints(original.points, next.points)) return;
  past.value = [...past.value.slice(-39), original.points];
  future.value = [];
  local.value = next;
  error.value = '';
  emit('change', copyCurve(next));
}
function history(redo: boolean) {
  cancel();
  const source = redo ? future : past, destination = redo ? past : future;
  const points = source.value.pop();
  if (!points) return;
  destination.value.push(local.value.points);
  local.value = { ...local.value, points };
  selected.value = -1;
  emit('change', copyCurve(local.value));
}
function shortcut(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z' ||
      (event.target as Element).closest('input,select,textarea')) return;
  event.preventDefault(); event.stopPropagation(); history(event.shiftKey);
}
function retarget(event: Event) {
  const target = (event.target as HTMLSelectElement).value;
  emit('change', retargetCurve(props.curve, target, props.definitions[target], props.baseValue(target)));
}
function update(index: number, candidate: ControlPoint, preview = false) {
  const result = editPoint(local.value, index, candidate, definition.value);
  if (typeof result === 'string') { error.value = result; return false; }
  selected.value = result.index;
  if (preview) local.value = result.curve; else commit(result.curve);
  return true;
}
function coordinate(event: PointerEvent) {
  const element = svg.value!;
  const matrix = element.getScreenCTM();
  if (!matrix || !definition.value) return;
  const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return pointFromPosition(p.x / width.value, p.y / height, definition.value!, props.range, props.snap);
}

function draw(candidate: ControlPoint) {
  if (!gesture || !definition.value) return;
  const points = pencilStroke(local.value.points, gesture.last, candidate, definition.value, props.snap);
  gesture.last = candidate;
  selected.value = points.indexOf(candidate);
  local.value = { ...local.value, points };
}
function down(event: PointerEvent, index = -1) {
  if (gesture || event.button !== 0 || !definition.value || diagnostic.value) return;
  event.preventDefault();
  const candidate = coordinate(event); if (!candidate) return;
  if (tool.value === 'Erase') { if (index >= 0) remove(index); return; }
  const selection = selected.value;
  if (tool.value === 'Point' && index < 0) {
    const existing = local.value.points.findIndex(p => p.beat === candidate.beat);
    if (existing >= 0) selected.value = existing;
    else update(-1, candidate);
    focusPoint(); return;
  }
  gesture = { pointer: event.pointerId, original: local.value, index, last: candidate, selection };
  svg.value!.setPointerCapture(event.pointerId);
  if (tool.value === 'Pencil') { svg.value!.focus({ preventScroll: true }); draw(candidate); }
  else { selected.value = index; focusPoint(); }
}
function move(event: PointerEvent) {
  if (gesture && gesture.pointer !== event.pointerId) return;
  const candidate = coordinate(event); if (!candidate) return;
  cursor.value = candidate;
  if (!gesture) return;
  if (tool.value === 'Pencil') { draw(candidate); return; }
  const current = local.value.points[gesture.index];
  if (current.beat === candidate.beat && current.value === candidate.value) return;
  if (update(gesture.index, candidate, true)) gesture.index = selected.value;
}
function up(event: PointerEvent) {
  if (!gesture || gesture.pointer !== event.pointerId) return;
  const original = gesture.original;
  gesture = undefined;
  if (svg.value?.hasPointerCapture(event.pointerId)) svg.value.releasePointerCapture(event.pointerId);
  commit(local.value, original);
  focusPoint();
}
function focusPoint() { nextTick(() => svg.value?.querySelector<SVGElement>(`[data-point-index="${selected.value}"]`)?.focus({ preventScroll: true })); }
function remove(index: number) {
  const next = copyCurve(local.value); next.points.splice(index, 1); selected.value = Math.min(index, next.points.length - 1); commit(next); focusPoint();
}
function key(event: KeyboardEvent, index: number) {
  if (event.key === 'Escape') { event.preventDefault(); cancel(); return; }
  selected.value = index;
  if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); remove(index); return; }
  if (!definition.value || diagnostic.value) return;
  const candidate = { ...local.value.points[index] }, def = definition.value;
  const [min, max] = valueBounds(def), delta = (event.shiftKey ? 10 : 1);
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') candidate.beat = clamp(candidate.beat + (event.key === 'ArrowRight' ? 1 : -1) * (props.snap || 0.01) * delta, 0, 1e7);
  else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    const direction = event.key === 'ArrowUp' ? 1 : -1;
    candidate.value = def.options ? def.options[clamp(def.options.indexOf(candidate.value) + direction, min, max)]
      : clamp(Number(candidate.value) + direction * (max - min) / 100 * delta, min, max);
  } else return;
  event.preventDefault(); update(index, candidate); focusPoint();
}
function inputPoint(event: Event, index: number, field: 'beat' | 'value') {
  const input = event.target as HTMLInputElement, raw = input.value;
  if (!raw.trim() || !Number.isFinite(Number(raw))) { error.value = 'Enter a finite number.'; return; }
  update(index, { ...local.value.points[index], [field]: Number(raw) });
}
function optionPoint(event: Event, index: number) {
  const value = definition.value?.options?.[Number((event.target as HTMLSelectElement).value)];
  if (value !== undefined) update(index, { ...local.value.points[index], value });
}
function addPoint() {
  if (!definition.value) return;
  const beat = local.value.points.length ? local.value.points.at(-1)!.beat + 4 : props.range.start;
  const result = update(-1, { beat, value: local.value.points.at(-1)?.value ?? props.baseValue(props.curve.target) });
  if (result && beat > props.range.end) emit('extend', beat);
}
</script>

<template>
  <div class="automation-editor" :aria-label="`${definition?.label ?? curve.target} automation editor`" @keydown.esc="cancel" @keydown="shortcut">
    <div class="lane-header">
      <button :aria-expanded="!folded" :aria-label="folded ? 'Expand lane' : 'Collapse lane'" @click="folded = !folded">
        <i :class="folded ? 'mdi mdi-chevron-right' : 'mdi mdi-chevron-down'" />
      </button>
      <select class="target" aria-label="Control" :value="curve.target" @change="retarget">
        <option v-if="!definition" :value="curve.target">{{ curve.target }}</option>
        <option v-for="item in targets" :key="item.value" :value="item.value">{{ item.title }}</option>
      </select>
      <span v-if="definition?.unit">{{ definition.unit }}</span>
      <span v-if="definition?.scope === 'bus'">Song</span>
      <select v-else aria-label="Clock" :value="curve.clock ?? 'song'"
        @change="emit('change', { ...curve, clock: ($event.target as HTMLSelectElement).value as Automation['clock'] })">
        <option value="song">Song</option><option value="note">Per note</option>
      </select>
      <select v-if="lanes && definition?.scope === 'voice'" aria-label="Drum lane" :value="curve.lane ?? ''"
        @change="emit('change', { ...curve, lane: ($event.target as HTMLSelectElement).value === '' ? undefined : Number(($event.target as HTMLSelectElement).value) })">
        <option value="">All lanes</option>
        <option v-for="item in lanes" :key="item.value" :value="item.value">{{ item.title }}</option>
      </select>
      <button :aria-pressed="!!curve.loop" title="Repeat between first and last points" @click="emit('change', { ...curve, loop: !curve.loop })">
        <i class="mdi mdi-repeat" /> Loop
      </button>
      <svg v-if="folded" viewBox="0 -2 120 28" width="120" height="28" aria-hidden="true">
        <path v-if="definition" :d="curvePath(curve, definition, range, 120, 24)" class="curve-line" />
      </svg>
      <button class="remove" aria-label="Delete lane" title="Delete lane" @click="emit('remove')"><i class="mdi mdi-trash-can-outline" /></button>
    </div>
    <div v-show="!folded">
      <div class="curve-toolbar">
        <div class="buttons">
          <button v-for="(name, i) in tools" :key="name" :aria-pressed="tool === name" @click="tool = name">
            <i :class="'mdi mdi-' + ['cursor-default', 'pencil', 'eraser'][i]" /> {{ name }}
          </button>
        </div>
        <div class="buttons">
          <button v-for="shape in shapes" :key="shape" :aria-pressed="curve.interpolation === shape"
            :disabled="!!definition?.options && shape !== 'step'" @click="emit('change', { ...curve, interpolation: shape })">
            <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6"
              :d="shape === 'linear' ? 'M1 12L17 2' : shape === 'step' ? 'M1 12H9V2H17' : 'M1 12C10 12 8 2 17 2'" /></svg>
            {{ shape }}
          </button>
        </div>
        <div class="buttons">
          <button aria-label="Undo point edit" title="Undo point edit (Ctrl+Z)" :disabled="!past.length" @click="history(false)"><i class="mdi mdi-undo" /></button>
          <button aria-label="Redo point edit" title="Redo point edit (Ctrl+Shift+Z)" :disabled="!future.length" @click="history(true)"><i class="mdi mdi-redo" /></button>
        </div>
      </div>
      <div class="curve-graph">
        <div class="readout">
          <span>{{ curve.clock === 'note' ? 'Beats from attack' : 'Song beats' }}</span>
          <span v-if="cursor">Beat {{ format(cursor.beat) }} · {{ typeof cursor.value === 'number' ? format(cursor.value) : cursor.value }} {{ definition?.unit }}</span>
          <span v-else-if="repeats">Loop · {{ format(local.points.at(-1)!.beat - local.points[0].beat) }} beats</span>
          <span v-else>{{ local.points.length }} points</span>
        </div>
        <svg ref="svg" :viewBox="`-82 -14 ${width + 110} 240`" preserveAspectRatio="none" role="group" tabindex="-1"
          :aria-label="`${definition?.label ?? curve.target} curve graph`"
          @pointermove="move" @pointerleave="cursor = undefined" @pointerup="up" @pointercancel="cancel" @lostpointercapture="cancel">
          <rect class="curve-background" :width="width" :height="height" @pointerdown="down($event)" />
          <g class="curve-grid" aria-hidden="true">
            <g v-for="tick in xTicks" :key="tick.beat">
              <line :class="{bar: tick.bar}" :x1="tick.x" y1="0" :x2="tick.x" :y2="height" />
              <text v-if="tick.label" :x="tick.x" y="215" text-anchor="middle">{{ tick.beat }}</text>
            </g>
            <g v-for="tick in yTicks" :key="tick.value">
              <line x1="0" :y1="tick.y" :x2="width" :y2="tick.y" />
              <text x="-10" :y="tick.y + 4" text-anchor="end">{{ tick.value }}</text>
            </g>
          </g>
          <svg :width="width" :height="height" overflow="hidden" aria-hidden="true" class="curve-line-layer">
            <template v-if="repeats">
              <rect :x="repeats.start" :width="width - repeats.start" :height="height" fill="var(--lane)" opacity=".08" />
              <use v-for="offset in repeats.offsets" :key="offset" :href="'#' + pathId" :x="offset" opacity=".5" />
              <text v-if="!repeats.offsets.length" :x="repeats.start+6" y="20">Zoom in for repeats</text>
            </template>
            <path :id="pathId" :d="path" class="curve-line" />
            <g v-if="crosshair" stroke="var(--lane)" stroke-dasharray="3 4" opacity=".7">
              <line :x1="crosshair.x * width" :x2="crosshair.x * width" y1="0" :y2="height" />
              <line x1="0" :x2="width" :y1="crosshair.y * height" :y2="crosshair.y * height" />
            </g>
          </svg>
          <circle v-for="p in visiblePoints" :key="p.index" :data-point-index="p.index" :cx="p.position.x * width" :cy="p.position.y * height"
            :r="selected === p.index ? 6 : 4.5" tabindex="0" role="button"
            :aria-label="`Point ${p.index + 1}, beat ${p.beat}, value ${p.value}`" :aria-pressed="selected === p.index"
            class="curve-point" :class="{ selected: selected === p.index }"
            @focus="selected = p.index" @pointerdown.stop="down($event, p.index)" @keydown="key($event, p.index)" />
          <text v-if="!local.points.length" :x="width / 2" y="96" text-anchor="middle" class="curve-empty">Click to begin</text>
        </svg>
      </div>
      <p class="curve-hint">{{ tool === 'Point' ? 'Click to add · Drag to move · Arrows to adjust · Delete to remove' :
        tool === 'Pencil' ? 'Drag to redraw a range · Escape cancels the stroke' : 'Click a handle to erase it' }}</p>
    <p v-if="error || diagnostic" role="alert" class="curve-error">{{ error || diagnostic }}</p>
    <div v-if="point" class="curve-point-fields">
      <strong>Point {{ selected + 1 }}</strong>
      <label>Beat <input aria-label="Selected point beat" type="number" step="any" :value="point.beat" @change="inputPoint($event, selected, 'beat')"></label>
      <label>Value <select v-if="definition?.options" aria-label="Selected point value" :value="definition.options.indexOf(point.value)" @change="optionPoint($event, selected)"><option v-for="(option, i) in definition.options" :key="i" :value="i">{{ option }}</option></select>
        <input v-else aria-label="Selected point value" type="number" step="any" :value="point.value" @change="inputPoint($event, selected, 'value')"></label>
      <button @click="remove(selected)">Delete selected point</button>
    </div>
    <button :disabled="!definition" @click="addPoint">Add point</button>
    <details :open="tableOpen" @toggle="tableOpen = ($event.target as HTMLDetailsElement).open">
      <summary>All points ({{ local.points.length }})</summary>
      <template v-if="tableOpen">
      <div v-for="(p, index) in local.points" :key="index" class="curve-point-fields">
        <button @click="selected = index; focusPoint()">Point {{ index + 1 }}</button>
        <label>Beat <input :aria-label="`Point ${index + 1} beat`" type="number" step="any" :value="p.beat" @change="inputPoint($event, index, 'beat')"></label>
        <label>Value <select v-if="definition?.options" :aria-label="`Point ${index + 1} value`" :value="definition.options.indexOf(p.value)" @change="optionPoint($event, index)"><option v-for="(option, i) in definition.options" :key="i" :value="i">{{ option }}</option></select>
          <input v-else :aria-label="`Point ${index + 1} value`" type="number" step="any" :value="p.value" @change="inputPoint($event, index, 'value')"></label>
        <button :aria-label="`Delete point ${index + 1}`" @click="remove(index)">Delete</button>
      </div>
      </template>
    </details>
    </div>
  </div>
</template>

<style scoped>
.automation-editor { color: #dfebf5; background: #161e27; border: 1px solid #384654; border-left: 3px solid var(--lane); border-radius: 7px; margin: 10px 0; padding: 10px; font-size: 12px; }
.lane-header, .curve-toolbar, .curve-point-fields, .buttons, label { display:flex; align-items:center; gap: 7px; flex-wrap: wrap; }
.lane-header, .curve-toolbar { justify-content: flex-start; }
.curve-toolbar, .curve-point-fields { margin: 9px 0; }
.buttons { gap: 2px; }
.buttons:last-child, .remove { margin-left: auto; }
.buttons button { text-transform: capitalize; }
.buttons svg, i { vertical-align: middle; }
i { font-size: 15px; }
.automation-editor .lane-header .target { color: var(--lane); font-weight: 700; width: 190px; }
.automation-editor button[aria-pressed=true] { color: var(--lane); border-color: var(--lane); background: color-mix(in srgb, var(--lane) 12%, #161e27); }
.curve-hint, .lane-header span { color:#b1bfce; }
.curve-hint { margin: 6px 0; }
.curve-graph { background: #101720; border-radius: 4px; }
.readout { padding: 6px 10px; font: 11px monospace; color:var(--lane); display:flex; justify-content: space-between; flex-wrap:wrap; }
.curve-graph > svg { width:100%; height:240px; display:block; touch-action:none; outline:none; }
.curve-background { fill: #151f29; cursor:crosshair; }
.curve-grid, .curve-line-layer, .curve-empty { pointer-events:none; }
.curve-grid line { stroke:#9eb3cc; stroke-opacity:.14; }
.curve-grid .bar { stroke-opacity:.42; }
text { fill:#b4c5d6; font: 11px monospace; }
.curve-line, .curve-point { stroke:var(--lane); stroke-width:2; fill:none; vector-effect:non-scaling-stroke; }
.curve-point { fill:#14212b; cursor:grab; }
.curve-point:hover, .curve-point.selected, .curve-point:focus { fill:#ffe3a6; stroke:#fff0c7; outline:none; }
.curve-error { color:#ffb2a7; margin: 8px 0; }
details { margin-top: 6px; }
summary { padding: 4px 0; cursor:pointer; }
@media (pointer: coarse) { .curve-point { r: 8px; } }
</style>
