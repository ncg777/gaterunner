<script setup lang="ts">
import { computed, ref } from 'vue';
import { validControl, type Automation, type ControlValue, type ParameterDefinition } from '../domain/development';
import { clamp, fitBeatRange, MAX_AUTOMATION_BEAT, navigateBeats, valueBounds } from '../domain/automationEditor';
import AutomationCurveEditor from './AutomationCurveEditor.vue';

const props = defineProps<{
  curves: Automation[];
  definitions: Record<string, ParameterDefinition>;
  targets: { title: string; value: string }[];
  lanes?: { title: string; value: number }[];
  baseValue: (target: string) => ControlValue;
  context: string;
  meter: number;
}>();
const emit = defineEmits<{ change: [curves: Automation[]] }>();
const target = ref(props.definitions.filterFrequency ? 'filterFrequency' : props.targets[0]?.value);
const snap = ref(0.25);
function fit() { return fitBeatRange(props.curves.flatMap(c => c.points)); }
const range = ref(fit());
const error = ref('');
const colors = ['#63dfc2', '#9abaff', '#f7ba7c', '#d8a7ff', '#ff96aa'];
const span = computed(() => range.value.end - range.value.start);
function setRange(start: number, end: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > MAX_AUTOMATION_BEAT || start >= end) {
    error.value = 'Choose increasing beats between 0 and 10000000.';
    return;
  }
  range.value = { start, end };
  error.value = '';
}
function navigate(factor: number, pages = 0) {
  const next = navigateBeats(range.value, factor, pages);
  setRange(next.start, next.end);
}
function add() {
  const key = target.value, def = props.definitions[key];
  if (!def) return;
  const base = props.baseValue(key);
  const value = validControl(base, def) ? base : def.options?.[0] ?? clamp(Number(base) || 0, ...valueBounds(def));
  const curve: Automation = {
    id: 'motion-' + crypto.randomUUID(), target: key, clock: 'song',
    interpolation: def.options ? 'step' : 'smooth',
    points: [{ beat: range.value.start, value }, { beat: range.value.end, value }],
  };
  emit('change', [...props.curves, curve]);
}
function replace(index: number, curve: Automation) {
  emit('change', props.curves.map((c, i) => i === index ? curve : c));
}
</script>

<template>
  <section class="lanes" aria-label="Automation lanes">
    <div class="lane-create">
      <v-autocomplete v-model="target" density="compact" variant="outlined" hide-details
        :items="targets" label="Automate a control" auto-select-first />
      <v-btn prepend-icon="mdi-plus" :disabled="!definitions[target]" @click="add">Add lane</v-btn>
    </div>
    <p v-if="!curves.length">Choose a control, add a lane and draw its movement in beats.</p>
    <div v-else class="timeline">
      <label>Snap
        <select v-model.number="snap" aria-label="Beat snap">
          <option :value="0">Off</option>
          <option v-for="n in [1,2,4,8,16]" :key="n" :value="1 / n">{{ n === 1 ? '1' : '1/' + n }} beat</option>
        </select>
      </label>
      <div class="navigation">
        <button aria-label="Earlier beats" title="Earlier beats" :disabled="!range.start" @click="navigate(1, -.5)"><i class="mdi mdi-chevron-left" /></button>
        <button aria-label="Zoom out" title="Zoom out" :disabled="span >= MAX_AUTOMATION_BEAT" @click="navigate(2)"><i class="mdi mdi-magnify-minus-outline" /></button>
        <button aria-label="Zoom in" title="Zoom in" :disabled="span <= 1/16" @click="navigate(.5)"><i class="mdi mdi-magnify-plus-outline" /></button>
        <button aria-label="Later beats" title="Later beats" :disabled="range.end >= MAX_AUTOMATION_BEAT" @click="navigate(1, .5)"><i class="mdi mdi-chevron-right" /></button>
      </div>
      <button @click="range = fit(); error = ''">Fit all</button>
      <label>From <input aria-label="Visible start beat" type="number" step="any" :value="range.start"
        @change="setRange(($event.target as HTMLInputElement).valueAsNumber, range.end)"></label>
      <label>To <input aria-label="Visible end beat" type="number" step="any" :value="range.end"
        @change="setRange(range.start, ($event.target as HTMLInputElement).valueAsNumber)"></label>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <AutomationCurveEditor v-for="(curve,i) in curves" :key="curve.id" :style="{ '--lane': colors[i % colors.length] }"
      :curve="curve" :definitions="definitions" :targets="targets" :lanes="lanes" :base-value="baseValue"
      :context="context" :range="range" :snap="snap" :meter="meter"
      @change="replace(i,$event)" @extend="setRange(range.start, $event)"
      @remove="emit('change', curves.filter((_,index) => index !== i))" />
  </section>
</template>

<style scoped>
.lanes { margin: 10px 0 24px; font-size: 13px; }
.lane-create, .timeline, .navigation, label { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.lane-create { margin-bottom: 12px; }
.lane-create :deep(.v-input) { flex: 1 1 170px; min-width: 0; }
.timeline { margin-bottom: 8px; }
.navigation { gap: 2px; }
.navigation button { padding: 2px; width: 32px; font-size: 18px; }
.lanes :deep(:where(.timeline, .automation-editor) :is(select, input, button)) {
  color: #e0e7ed; font: inherit; background: #202933; border: 1px solid #404c59;
  border-radius: 5px; padding: 4px 8px; min-height: 32px; max-width: 100%;
}
.lanes :deep(:is(.timeline, .automation-editor) input[type=number]) { width: 85px; }
.lanes :deep(:is(.timeline, .automation-editor) select) { appearance: auto; color-scheme: dark; }
.lanes :deep(button:disabled) { opacity: .45; }
.lanes :deep(:is(.timeline, .automation-editor) button:enabled:hover) { border-color: #b6c8d8; }
.lanes :deep(:is(button,summary,input,select):focus-visible) { outline: 2px solid #f2b84b; outline-offset: 1px; }
[role=alert] { color: #ffb2a7; }
@media (pointer: coarse) {
  .lanes :deep(:where(.timeline, .automation-editor) :is(select, input, button)) { min-height: 42px; }
}
</style>
