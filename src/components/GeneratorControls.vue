<template>
  <section class="generator-controls" :aria-label="`${mode} generator controls`">
    <p class="text-body-2 mb-4">{{ descriptions[mode] }}</p>
    <template v-if="mode === 'virtual-analog'">
      <v-select label="Analog starting point" :items="patches" :model-value="selectedPatch" variant="outlined"
        @update:modelValue="applyPatch" />
      <v-row>
        <v-col v-for="key in waveKeys" :key="key" cols="12" md="6">
          <v-select :label="'Oscillator ' + key.slice(-1)" :items="ANALOG_WAVES" variant="outlined"
            :model-value="settings['virtual-analog'][key]" @update:modelValue="update(key, $event)" />
        </v-col>
      </v-row>
      <v-select label="Analog filter" :items="ANALOG_FILTERS" variant="outlined"
        :model-value="settings[mode].filter" @update:modelValue="update('filter', $event)" />
    </template>
    <v-select v-if="mode === 'modal'" :model-value="settings.modal.material" label="Resonant material"
      :items="['bell', 'bar', 'glass', 'harmonic']" variant="outlined" @update:modelValue="update('material', $event)" />
    <template v-if="mode === 'granular'">
      <v-select :model-value="settings.granular.asset" label="Grain sample" :items="assets.map(a => ({ title: a.name, value: a.hash }))"
        variant="outlined" @update:modelValue="update('asset', $event)" />
      <p v-if="!assets.length" class="text-body-2 mb-3">Open Samples in the editor dock, import a WAV, then choose it here.</p>
      <p v-else-if="!assets.some(a => a.hash === settings.granular.asset)" class="text-body-2 mb-3">Choose an available sample to play this generator.</p>
    </template>
    <v-row>
      <v-col v-for="field in GENERATOR_FIELDS[mode]" :key="field.key" cols="12" md="6">
        <EditableSlider :model-value="value(field.key)" :label="`${field.label}: ${format(field.key, field.step)}`"
          :min="field.min" :max="field.max" :step="field.step" @update:modelValue="update(field.key, $event)" />
      </v-col>
    </v-row>
    <p class="text-caption text-medium-emphasis mt-3">{{ modulationHints[mode] }} Amp/pitch envelopes and filter motion remain in Modulation.</p>
  </section>
</template>
<script setup lang="ts">
import EditableSlider from './EditableSlider.vue';
import { computed } from 'vue';
import { ANALOG_FILTERS, ANALOG_WAVES, GENERATOR_FIELDS, normalizeGeneratorEngines, type GeneratorMode, type GeneratorEngines } from '../audio/generatorSettings';
import type { SampleAsset } from '../domain/development';
const props = defineProps<{ mode: GeneratorMode; settings: GeneratorEngines; assets: readonly SampleAsset[] }>();
const emit = defineEmits<{ 'update:settings': [settings: GeneratorEngines] }>();
const waveKeys = ['waveA', 'waveB'] as const;
const patches = [
  { title: 'Twin saws', value: {} },
  { title: 'Round bass', value: { waveB: 'Pulse', coarse: -12, fine: 0, sub: 0.35, cutoff: 720, drive: 9, filter: 'Low-pass 24' } },
  { title: 'Slow beating pad', value: { waveB: 'Triangle', fine: -4, drift: 6, noise: 0.04, cutoff: 1800, sub: 0 } },
  { title: 'Hollow fifth', value: { waveA: 'Pulse', waveB: 'Pulse', coarse: 7, width: 0.34, filter: 'Band-pass', cutoff: 1200, tracking: 1 } },
  { title: 'Prime chimes', value: { waveA: 'Primes', waveB: 'Sine⁹', coarse: 12, sub: 0, cutoff: 7600, drive: 0 } },
  { title: 'Binary haze', value: { waveA: 'Thue–Morse', waveB: 'Fejér', fine: 4, drift: 5, shape: 0.75, cutoff: 5800 } },
  { title: 'Bright strings', value: { coarse: 12, fine: -8, mix: 0.3, filter: 'High-pass', cutoff: 350, sub: 0, drift: 4 } },
].map(p => ({ title: p.title, value: normalizeGeneratorEngines({ 'virtual-analog': p.value })['virtual-analog'] }));
const selectedPatch = computed(() => patches.find(p =>
  JSON.stringify(p.value) === JSON.stringify(props.settings['virtual-analog']))?.value ?? 'Custom');
function applyPatch(value: unknown) {
  emit('update:settings', normalizeGeneratorEngines({ ...props.settings, 'virtual-analog': value }));
}
const descriptions: Record<GeneratorMode, string> = {
  'virtual-analog': 'Blend two oscillators with a sine sub and noise. Pulse width affects both pulse waves. Math wave shape morphs a pure tone into Sine⁹, Fejér, Primes or Thue–Morse.',
  modal: 'Strike a bank of independently decaying resonances. Choose bells, bars, glass or a harmonic body; damping makes the higher modes fade faster.',
  pulse: 'A continuously variable pulse spectrum. Move width by hand or with modulation to animate hollow leads, basses and pads.',
  fm: 'A sine modulator changes a sine carrier’s frequency. Ratio sets the spacing of the added tones; index and its envelope shape their strength.',
  pluck: 'Seeded excitation rings through a tuned string. Brightness controls high-frequency loss; position changes the initial pluck color. The tuning range is 20–8,000 Hz.',
  granular: 'Play overlapping, windowed grains from an imported sample. Position and scatter explore the recording; root note sets its tuning. Stereo samples are mixed to mono before track pan and effects.',
};
const modulationHints: Record<GeneratorMode, string> = {
  'virtual-analog': 'Try a slow LFO on Pulse width or Analog oscillator balance and an envelope on Analog cutoff.',
  modal: 'Route an envelope or LFO to Modal damping.', pulse: 'Route an envelope or LFO to Pulse width.',
  fm: 'Route an envelope or LFO to FM index.', pluck: 'Route an envelope or LFO to Pluck brightness.',
  granular: 'Route envelopes or LFOs to Grain position and Grain size. Up to 32 grains can overlap per voice.',
};
function value(key: string): number { return (props.settings[props.mode] as unknown as Record<string, number>)[key]; }
function format(key: string, step: number) { return value(key).toFixed(step === 1 ? 0 : step < 0.01 ? 3 : 2); }
function update(key: string, value: unknown) {
  emit('update:settings', normalizeGeneratorEngines({ ...props.settings, [props.mode]: { ...props.settings[props.mode], [key]: value } }));
}
</script>
