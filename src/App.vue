<template>
  <v-app class="app-shell daw-shell">
    <v-main class="workspace-main">
      <header class="project-bar">
        <div class="brand-group">
          <span class="brand-mark">
            <v-icon size="22">mdi-waveform</v-icon>
          </span>
          <h1>
            GateRunner
            <span>COMPOSITION STUDIO</span>
          </h1>
          <span class="version-pill">{{ appVersion }}</span>
        </div>
        <PresetManager
          ref="presetManager"
          :initial-library="initialPresetLibrary"
          :initial-dirty="isDirty"
          :draft-data="draftData"
          :apply-draft-data="applyDraftData"
          :confirm-discard-changes="confirmDiscardChanges"
          :ask-for-confirmation="askForConfirmation"
          :ask-for-text-input="askForTextInput"
          :show-notice="showNotice"
          @dirty-change="handlePresetDirtyChange"
          @help="openHelp('presets')"
        />
        <v-btn
          icon="mdi-help-circle-outline"
          variant="text"
          size="small"
          title="Help & reference"
          aria-label="Help and reference"
          @click="openHelp()"
        />
      </header>
      <div ref="transportBar" class="transport-bar" aria-label="Transport">
        <div class="transport-controls">
          <v-btn
            icon="mdi-skip-backward"
            variant="text"
            size="small"
            title="Return to start"
            aria-label="Return to start"
            @click="restartPlayback"
          />
          <v-btn
            class="play-toggle-btn"
            :icon="isRunning || isStarting ? 'mdi-stop' : 'mdi-play'"
            :color="isRunning || isStarting ? 'primary' : 'success'"
            variant="flat"
            size="small"
            :title="isStarting ? 'Cancel playback preparation (Space)' : isRunning ? 'Stop (Space)' : 'Play (Space)'"
            :aria-label="isStarting ? 'Cancel playback preparation' : isRunning ? 'Stop playback' : 'Play'"
            @click="toggleSequencer"
          />
        </div>
        <div class="position-display">
          <span class="transport-label" role="status">{{ isStarting ? playbackPreparation : isRunning ? 'PLAYING' : 'POSITION' }}</span>
          <strong>{{ transportPosition }}</strong>
        </div>
        <label class="tempo-display" :title="developmentPlayer ? 'Stop rendered playback to change tempo' : undefined">
          <span class="transport-label">TEMPO</span>
          <span>
            <input
              type="number"
              min="1"
              max="499"
              step="1"
              :value="bpm"
              :disabled="isStarting || !!developmentPlayer"
              aria-label="Tempo in BPM"
              @change="setTempo"
            />
            <small>BPM</small>
          </span>
        </label>
        <div class="loop-display">
          <v-icon size="17">mdi-repeat</v-icon>
          <span>
            Song loop
            <strong>{{ loopDurationSeconds.toFixed(2) }} s</strong>
          </span>
        </div>
        <div ref="workspaceModes" class="view-switcher workspace-modes" role="group" aria-label="Workspace layout">
          <button :aria-pressed="activeWorkspaceMode === 'overview'" @click="setWorkspaceMode('overview')">Overview</button>
          <button v-if="!compactWorkspace" :aria-pressed="activeWorkspaceMode === 'split'" @click="setWorkspaceMode('split')">Split</button>
          <button :aria-pressed="activeWorkspaceMode === 'editor'" @click="setWorkspaceMode('editor')">Editor</button>
        </div>
        <div class="transport-spacer" />
        <span class="audio-status">
          <span :class="{ active: isRunning }" />
          {{ useMidiOutput ? 'MIDI output' : 'Internal audio' }}
        </span>
        <div class="transport-actions">
          <v-btn
            prepend-icon="mdi-dock-left"
            :variant="inspectorVisible ? 'tonal' : 'text'"
            size="small"
            :title="inspectorVisible ? 'Hide inspector' : 'Show inspector'"
            :aria-expanded="inspectorVisible"
            aria-controls="workspace-inspector"
            @click="toggleInspector"
          >Inspector</v-btn>
          <v-menu v-model="transportMenuOpen" location="bottom end" :close-on-content-click="false">
            <template #activator="{ props }">
              <v-btn
                v-bind="props"
                variant="text"
                size="small"
                prepend-icon="mdi-tune-variant"
              >Audio / MIDI</v-btn>
            </template>
            <v-list density="compact" class="transport-action-menu">
              <v-list-item title="Audio / MIDI help" prepend-icon="mdi-help-circle-outline" @click="transportMenuOpen = false; openHelp(useMidiOutput ? 'midi' : 'audio')" />
              <v-list-item
                v-if="!useMidiOutput"
                title="Live audio buffering"
                prepend-icon="mdi-tune"
                @click="showLiveAudio = true; transportMenuOpen = false"
              />
              <v-list-item :ripple="false">
                <v-switch
                  v-model="useMidiOutput"
                  label="MIDI Output"
                  hide-details
                  density="compact"
                  inset
                  @update:modelValue="updateMidiMode"
                />
              </v-list-item>
              <v-list-item v-if="useMidiOutput" :ripple="false">
                <v-select
                  v-model="selectedMidiDevice"
                  :items="midiDevices"
                  label="MIDI Device"
                  hide-details
                  density="compact"
                  variant="outlined"
                  @update:modelValue="updateMidiDevice"
                />
              </v-list-item>
            </v-list>
          </v-menu>
          <v-menu location="bottom end">
            <template #activator="{ props }">
              <v-btn
                v-bind="props"
                variant="tonal"
                color="primary"
                size="small"
                prepend-icon="mdi-export-variant"
                append-icon="mdi-chevron-down"
              >Export</v-btn>
            </template>
            <v-list density="compact">
              <v-list-item
                title="Download MIDI"
                prepend-icon="mdi-music-note"
                :disabled="isExporting"
                @click="downloadMIDI"
              />
              <v-list-item
                :title="isExporting ? 'Rendering WAV…' : 'Download WAV'"
                prepend-icon="mdi-waveform"
                :disabled="isExporting"
                @click="downloadWAV"
              />
              <v-list-item
                title="Stems, excerpts & portable project"
                prepend-icon="mdi-package-variant-closed"
                @click="openDock('render')"
              />
            </v-list>
          </v-menu>
        </div>
      </div>
      <div ref="workspaceLayout" class="workspace-layout" :class="{ 'inspector-hidden': !inspectorVisible, 'layout-split': activeWorkspaceMode === 'split' }">
        <aside v-show="inspectorVisible" ref="inspectorPanel" id="workspace-inspector" class="inspector" aria-label="Project and track inspector">
          <div class="panel-heading">INSPECTOR</div>
          <div class="inspector-section">
            <span class="eyebrow">PROJECT / HARMONY</span>
            <v-autocomplete
              label="Forte number"
              v-model="forte"
              :items="allChords"
              hide-details
              density="compact"
              variant="outlined"
              class="harmony-select"
              @update:modelValue="handleDraftChange"
            />
            <div class="pitch-classes">
              <span v-for="note in pitchClassNames" :key="note">{{ note }}</span>
            </div>
            <EditableSlider
              v-if="!useMidiOutput"
              :label="'A4 · ' + Number(a4).toFixed(1) + ' Hz'"
              :min="380"
              :max="500"
              :step="0.1"
              v-model="a4"
              @update:modelValue="handleDraftChange"
            />
          </div>
          <div v-if="currentTrack" class="inspector-section selected-track-inspector">
            <span class="eyebrow">SELECTED TRACK</span>
            <div class="inspector-track-name">
              <v-icon size="18">{{ currentTrack.trackKind === 'rhythmic' ? 'mdi-album' : 'mdi-piano' }}</v-icon>
              <strong>{{ currentTrack.name }}</strong>
            </div>
            <div class="track-facts">
              <span>{{ currentTrack.trackKind === 'rhythmic' ? 'Drum kit' : currentTrack.synthMode ?? 'Additive' }}</span>
              <span>{{ currentTrack.numerator }} beats / bar</span>
              <span>MIDI channel {{ currentTrack.midiChannel }}</span>
            </div>
            <EditableSlider
              v-if="!useMidiOutput"
              :label="'Track gain · ' + currentTrack.gain.toFixed(1) + ' dB'"
              :min="-96"
              :max="24"
              :step="0.1"
              :model-value="currentTrack.gain"
              @update:modelValue="setTrackGain(currentTrack.id, $event)"
            />
            <EditableSlider
              :label="'Velocity · ' + currentTrack.velocityMultiplier.toFixed(2) + '×'"
              :min="0"
              :max="4"
              :step="0.01"
              :model-value="currentTrack.velocityMultiplier"
              @update:modelValue="handleTrackDraftChange({ ...currentTrack, velocityMultiplier: $event })"
            />
          </div>
          <div class="inspector-section inspector-links">
            <span class="eyebrow">TRACK DEVICES</span>
            <button @click="openEditor('sequence')">
              <v-icon size="16">mdi-grid</v-icon>
              Sequence
              <span>↗</span>
            </button>
            <button
              v-if="!useMidiOutput"
              @click="openEditor(currentTrack?.trackKind === 'rhythmic' ? 'drum-sounds' : 'generator')"
            >
              <v-icon size="16">mdi-sine-wave</v-icon>
              Instrument
              <span>↗</span>
            </button>
            <button v-if="!useMidiOutput" @click="openEditor('filter')">
              <v-icon size="16">mdi-filter-outline</v-icon>
              Filter & effects
              <span>↗</span>
            </button>
            <button @click="openDock('motion')">
              <v-icon size="16">mdi-chart-timeline-variant</v-icon>
              Automation
              <span>↗</span>
            </button>
          </div>
          <div v-if="!useMidiOutput" class="inspector-section master-inspector">
            <span class="eyebrow">MASTER OUTPUT</span>
            <button class="context-help" aria-label="Help: master output" title="Master output help" @click="openHelp('master')"><v-icon size="16">mdi-help-circle-outline</v-icon></button>
            <EditableSlider
              :label="Number(masterGain).toFixed(1) + ' dB'"
              :min="-96"
              :max="12"
              :step="0.1"
              v-model="masterGain"
              @update:modelValue="handleDraftChange"
            />
            <button class="text-action" @click="openEditor('reverb')">
              Global reverb
              <v-icon size="14">mdi-arrow-top-right</v-icon>
            </button>
            <MasterPulseControls :model-value="masterPulse" :bpm="bpm" @update:model-value="handleMasterPulseChange" />
          </div>
          <div class="inspector-footer">
            <kbd>SPACE</kbd>
            Play / stop
            <span>Drag tracks to reorder</span>
          </div>
        </aside>
        <div
          class="studio-workspace"
          :class="`workspace-${activeWorkspaceMode}`"
          :style="{ '--overview-share': `${splitPercentage}fr`, '--editor-share': `${100 - splitPercentage}fr` }"
        >
          <section v-show="activeWorkspaceMode !== 'editor'" ref="overviewPanel" id="workspace-overview" class="arrangement-panel" aria-label="Arrangement workspace">
            <div class="workspace-toolbar">
              <div class="view-switcher" role="group" aria-label="Main view">
                <button :class="{ active: mainView === 'arrangement' }" @click="mainView = 'arrangement'">
                  <v-icon size="16">mdi-view-sequential-outline</v-icon>
                  Arrangement
                </button>
                <button :class="{ active: mainView === 'mixer' }" @click="mainView = 'mixer'">
                  <v-icon size="16">mdi-tune-vertical</v-icon>
                  Mixer
                </button>
              </div>
              <span class="workspace-summary">{{ tracks.length }}{{ tracks.length === 1 ? 'track' : 'tracks' }}</span>
              <div class="toolbar-spacer" />
              <label v-if="mainView === 'arrangement'" class="zoom-control">
                <v-icon size="15">mdi-magnify</v-icon>
                <input
                  v-model.number="timelineZoom"
                  type="range"
                  min="1"
                  max="4"
                  step="0.25"
                  aria-label="Timeline zoom"
                />
                <span>{{ Math.round(timelineZoom * 100) }}%</span>
              </label>
              <v-menu location="bottom end">
                <template #activator="{ props }">
                  <v-btn v-bind="props" prepend-icon="mdi-plus" variant="text" size="small">Add track</v-btn>
                </template>
                <v-list density="compact">
                  <v-list-item
                    title="Add melodic track"
                    prepend-icon="mdi-piano"
                    @click="addTrack('melodic')"
                  />
                  <v-list-item
                    title="Add rhythmic track"
                    prepend-icon="mdi-album"
                    @click="addTrack('rhythmic')"
                  />
                </v-list>
              </v-menu>
            </div>
            <TrackStrip
              v-show="mainView === 'arrangement'"
              :tracks="tracks"
              :scheduled-events="timelineEvents"
              :selected-track-id="selectedTrackId"
              :track-mix-states="trackMixStates"
              :bitmask-sequence-input="bitmaskSequenceInput"
              :loop-duration-seconds="loopDurationSeconds"
              :bpm="bpm"
              :zoom="timelineZoom"
              :playhead="playheadProgress"
              @select-track="handleTrackSelection"
              @edit-track="editTrackPattern($event, '')"
              @edit-pattern="editTrackPattern"
              @track-name-input="handleTrackNameInput"
              @commit-track-name="commitTrackName"
              @toggle-muted="toggleTrackMuted"
              @toggle-soloed="toggleTrackSoloed"
              @duplicate-track="duplicateTrack"
              @remove-track="removeTrack"
              @reorder-tracks="reorderTracks"
              @bitmask-sequence-input="handleBitmaskSequenceInput"
            />
            <TrackMixer
              v-show="mainView === 'mixer'"
              :tracks="tracks"
              :selected-track-id="selectedTrackId"
              :track-mix-states="trackMixStates"
              :master-gain="masterGain"
              :midi-output="useMidiOutput"
              @select="handleTrackSelection"
              @gain="setTrackGain"
              @mute="toggleTrackMuted"
              @solo="toggleTrackSoloed"
              @master="masterGain = $event; handleDraftChange()"
              @edit="editMixerInstrument"
            />
            <div class="arrangement-footer">
              <span>
                <span class="status-dot" />
                {{ isStarting ? 'Preparing audio…' : isRunning ? 'Playback running' : 'Ready' }}
              </span>
              <span>{{ mainView === 'arrangement' ? 'Double-click a pattern to edit' : 'Faders control track output gain' }}</span>
              <span>Loop · {{ loopDurationSeconds.toFixed(2) }} s</span>
            </div>
          </section>
          <div
            v-if="activeWorkspaceMode === 'split'"
            class="workspace-divider"
            role="separator"
            tabindex="0"
            aria-label="Overview pane size"
            aria-orientation="horizontal"
            aria-controls="workspace-overview"
            aria-valuemin="30"
            aria-valuemax="70"
            :aria-valuenow="splitPercentage"
            :aria-valuetext="`${splitPercentage}% overview`"
            @pointerdown="startSplitDrag"
            @pointermove="moveSplitDrag"
            @keydown="resizeSplitWithKey"
          />
          <section v-show="activeWorkspaceMode !== 'overview'" ref="editorPanel" class="detail-dock" aria-label="Selected track editor">
            <div class="dock-heading">
              <span class="dock-track">
                <v-icon size="16">mdi-pencil-box-outline</v-icon>
                {{ currentTrack?.name }}
              </span>
              <nav class="dock-tabs" aria-label="Editor views">
                <button :class="{ active: dockView === 'editor' }" @click="openDock('editor')">Track editor</button>
                <button :class="{ active: dockView === 'phrases' }" @click="openDock('phrases')">Phrases</button>
                <button :class="{ active: dockView === 'steps' }" @click="openDock('steps')">Articulation</button>
                <button :class="{ active: dockView === 'motion' }" @click="openDock('motion')">Automation</button>
                <button :class="{ active: dockView === 'returns' }" @click="openDock('returns')">Routing</button>
                <button :class="{ active: dockView === 'samples' }" @click="openDock('samples')">Samples</button>
                <button :class="{ active: dockView === 'render' }" @click="openDock('render')">Render</button>
              </nav>
              <button class="context-help dock-help" aria-label="Help for current editor" title="Help for current editor (F1)" @click="openContextHelp"><v-icon size="16">mdi-help-circle-outline</v-icon><span>Help</span></button>
              <button
                v-if="activeWorkspaceMode === 'split'"
                type="button"
                class="dock-toggle"
                title="Hide editor"
                aria-label="Hide editor"
                @click="setWorkspaceMode('overview')"
              >
                <v-icon size="18">mdi-chevron-down</v-icon>
              </button>
              <button
                type="button"
                class="dock-toggle"
                :title="activeWorkspaceMode === 'editor' ? 'Restore layout' : 'Maximize editor'"
                :aria-label="activeWorkspaceMode === 'editor' ? 'Restore layout' : 'Maximize editor'"
                @click="setWorkspaceMode(activeWorkspaceMode === 'editor' ? previousWorkspaceMode : 'editor')"
              >
                <v-icon size="18">{{ activeWorkspaceMode === 'editor' ? 'mdi-arrow-collapse' : 'mdi-arrow-expand' }}</v-icon>
              </button>
            </div>
            <div class="dock-body" role="region" aria-label="Editor controls" tabindex="0">
              <EditorSurface
                ref="trackEditor"
                v-show="dockView === 'editor'"
                :tracks="tracks"
                :track="currentTrack"
                :scale="selectedTrackScale"
                :reverb="reverbSettings"
                :assets="studio?.assets ?? []"
                :bpm="bpm"
                :midi-output="useMidiOutput"
                :workspace-mode="activeWorkspaceMode"
                @track-change="handleTrackDraftChange"
                @reverb-change="handleReverbDraftChange"
              />
              <DevelopmentPanel
                v-show="dockView !== 'editor'"
                embedded
                :active-tab="dockView === 'editor' ? 'phrases' : dockView"
                :project="draftData"
                :track-id="selectedTrackId"
                @update:project="handleStudioProjectChange"
              />
            </div>
          </section>
        </div>
      </div>
      <ExportProgressDialog
        :visible="isExporting"
        :format="exportFormat"
        :progress="exportProgress"
        :status="exportStatus"
        @cancel="cancelWavExport"
      />
      <v-dialog v-model="showConfirmDialog" max-width="460px" persistent>
        <v-card class="rename-dialog-card">
          <v-card-title class="text-h6">{{ confirmDialogTitle }}</v-card-title>
          <v-card-text>{{ confirmDialogMessage }}</v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="resolveConfirmDialog(false)">Cancel</v-btn>
            <v-btn color="error" @click="resolveConfirmDialog(true)">{{ confirmDialogConfirmLabel }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
      <v-dialog v-model="showInputDialog" max-width="460px" persistent>
        <v-card class="rename-dialog-card">
          <v-card-title class="text-h6">{{ inputDialogTitle }}</v-card-title>
          <v-card-text>
            <v-text-field
              v-model="inputDialogValue"
              :label="inputDialogLabel"
              density="comfortable"
              variant="outlined"
              autofocus
              @keydown.enter.prevent="resolveInputDialog(true)"
            />
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="resolveInputDialog(false)">Cancel</v-btn>
            <v-btn
              color="primary"
              @click="resolveInputDialog(true)"
              :disabled="inputDialogValue.trim().length === 0"
            >{{ inputDialogConfirmLabel }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
      <HelpDialog v-model="showHelp" :app-version="appVersion" :topic="helpTopic" @navigate="navigateFromHelp" />
      <LiveAudioDialog
        v-if="!useMidiOutput"
        v-model="showLiveAudio"
        :mode="liveBuffering"
        :busy="isStarting || isExporting"
        :running="isRunning"
        @apply="applyLiveBuffering"
        @export="downloadLiveDiagnostics"
      />
    </v-main>
    <v-snackbar v-model="showPlaybackError" :timeout="5000" color="error" location="top">
      {{ playbackErrorMessage }}
      <template #actions>
        <v-btn variant="text" @click="showPlaybackError = false">Close</v-btn>
      </template>
    </v-snackbar>
    <v-snackbar v-model="showAppNotice" :timeout="3000" :color="appNoticeColor" location="top">
      {{ appNoticeMessage }}
      <template #actions>
        <v-btn variant="text" @click="showAppNotice = false">Close</v-btn>
      </template>
    </v-snackbar>
  </v-app>
</template>

<script lang="ts">
import pkg from '../package.json';
const appVersion = pkg.version;
type WorkspaceMode = 'overview' | 'split' | 'editor';
const compactWorkspaceQuery = '(max-width: 900px)';
const minOverviewShare = 30;
const maxOverviewShare = 70;
import { defineComponent, markRaw, type PropType } from 'vue';
import EditableSlider from './components/EditableSlider.vue';
import EditorSurface from './components/EditorSurface.vue';
import DevelopmentPanel from './components/DevelopmentPanel.vue';
import { buildLegacyTrackEvents, type ScheduledEvent } from './domain/scheduling';
import { usesDevelopment, normalizeStudio, type ProjectStudio } from './domain/development';
import { resolveProjectEvents, resolveProjectEventsWithScale, trackDurationBeats, type ResolvedProject } from './domain/developmentSchedule';
import { renderBrowserDevelopment } from './audio/browserDevelopment';
import { syncDetectors, disposeDetector } from './audio/liveSidechain';
import { canPlayDevelopmentLive, scheduleLiveDevelopmentSends } from './audio/liveDevelopment';
import ExportProgressDialog from './components/ExportProgressDialog.vue';
import HelpDialog from './components/HelpDialog.vue';
import { dockHelpTopics, type HelpTopic } from './help/content';
import LiveAudioDialog from './components/LiveAudioDialog.vue';
import { beginLiveScheduling, createLiveContext, exportLiveDiagnostics, readLiveBuffering, recordLiveGraphBuild, resetLiveScheduling, saveLiveBuffering, stopLiveDiagnostics, type LiveBuffering } from './audio/liveAudio';
import PresetManager from './components/PresetManager.vue';
import TrackStrip from './components/TrackStrip.vue';
import TrackMixer from './components/TrackMixer.vue';
import './style.css';
import './workspace.css';
import * as Tone from 'tone';
import { Midi } from '@tonejs/midi';
import { PCS12 } from 'ultra-mega-enumerator';
import {
  createReverbAudioChain,
  disposeReverbAudioChain,
  updateReverbAudioChain,
  setReverbOutputEnabled,
  type ReverbAudioChain,
} from './audio/reverb';
import { encodeWavInWorker } from './audio/wavWorker';
import { renderOfflineAudio } from './audio/offlineRender';
import { preparePeriodicWaveContext } from './audio/periodicWave';
import { configureRealtimeScheduling } from './audio/realtimeScheduling';
import { getMasterBus, disposeMasterBus, setMasterGainDb, setMasterPulse, resetMasterPulse } from './audio/masterBus';
import { normalizeMasterPulse, type MasterPulseSettings } from './audio/masterPulse';
import MasterPulseControls from './components/MasterPulseControls.vue';
import { sleepWhenSilent, type AudioSleep } from './audio/idleAudio';
import { buildTrackFadeEnvelope, getTrackFadeGain } from './audio/trackFade';
import { getStepDurations } from './audio/stepDurations';
import { applyTrackPhase } from './audio/trackPhase';
import { Phaser } from './audio/phaser';
import { TANH_CURVE } from './audio/trackDistortion';
import {
  createWaveshaperAudioChain,
  updateWaveshaperAudioChain,
  disposeWaveshaperAudioChain,
  type WaveshaperAudioChain,
} from './audio/waveshaperEffect';
import { setTremoloSpread, setChorusSpread } from './audio/tremolo';
import { getLfoFrequencyHz, getLfoSyncRateSeconds, type LfoWaveform } from './audio/lfo';
import { FilterLfo } from './audio/filterLfo';
import { CHOIR_FORMANT_BANDS, getChoirFormantBandGainLinear, type FormantBand } from './audio/choir';
import { normalizeSynthEngine, resolveSynthMode, resolveGeneratorEngine } from './audio/synthEngine';
import { prepareProjectGenerators } from './audio/generatorSource';
import { setFilterSettings } from './audio/filterSettings';
import { PitchEnvelopeSynth } from './audio/pitchEnvelopeSynth';
import { MonoGlideSynth } from './audio/monoGlideSynth';
import { triggerPooledNote } from './audio/pooledNote';
import { isMonophonic, limitPolyphony, type GlideCurve, type GlideMode } from './audio/glide';
import {
  claimVoices,
  getSynthVoiceCount,
  getScheduledVoiceCount,
  MAX_POOLED_VOICES,
  MAX_REALTIME_POOLED_VOICES,
  prewarmVoicePool,
  retainVoicePool,
  type SoundingNote,
} from './audio/voicePool';
import { createDrumInstrument, type DrumInstrument } from './audio/drumKit';
import { interpolateModulatedTonewheelDrawbars } from './audio/tonewheelWavetable';
import { generatePartialSpectrum, getEffectiveWaveform, normalizePartialGenerator } from './audio/partialGenerator';
import { getPartialSpectrumGain, getRealtimePartialSpectrumGain } from './audio/partialSpectrumGain';
import { blendModulatedPartialWavetableSpectra, preparePartialWavetable, getModulatedPartialWavetablePosition } from './audio/partialWavetable';
import {
  BREATH_FILTER_Q,
} from './audio/spectra';
import {
  quantizeNormalizedTime,
  resolveTimeWarpFunction,
  warpNormalizedTime,
} from './audio/timeWarp';
import {
  DEFAULT_PRESET_DATA,
  DEFAULT_PRESET_TRACK_DATA,
  PHASER_MAX_SWEEP_OCTAVES,
  arePresetDataEqual,
  buildDraftFromUrl,
  clonePresetData,
  clonePresetTrackData,
  getSelectedPreset,
  hasUrlPresetOverrides,
  normalizePresetData,
  normalizePresetTrackData,
  sanitizeTrackName,
  type EchoDelayValue,
  type ModulationRateValue,
  type PresetData,
  type PresetLibrary,
  type PresetReverbData,
  type PresetTrackData,
  type TrackKind,
} from './presets';
import {
  decodeRhythmSequence,
  buildDrumChokeMap,
  type DrumVoiceId,
  type RhythmHit,
} from './domain/rhythmTrack';
import {
  gateEventByActivation,
  parseBitmaskSequenceInput,
} from './trackActivation';

interface ChoirFormantPath {
  filter: Tone.Filter;
  gain: Tone.Gain;
}

interface ChoirFormantBank {
  input: Tone.Gain;
  output: Tone.Gain;
  formants: ChoirFormantPath[];
}

/** Tracks run either the pooled polyphonic engine or the single-voice glide engine. */
type TonewheelPolySynth = Tone.PolySynth<PitchEnvelopeSynth>;
type TrackSynth = TonewheelPolySynth | MonoGlideSynth;

/**
 * Per-track audio graph. Everything that is not always in the signal path is created
 * lazily the first time the track needs it, so a plain track (and every rhythm track)
 * only pays for the handful of nodes it actually uses instead of allocating the full
 * effect rack up front.
 */
interface TrackAudioChain {
  synth: TrackSynth | null;
  synthGain: Tone.Gain | null;
  noiseSynth: Tone.NoiseSynth | null;
  breathFilter: Tone.Filter | null;
  breathGain: Tone.Gain | null;
  filter: Tone.Filter | null;
  filterLfo: FilterLfo | null;
  choir: ChoirFormantBank | null;
  sourceBus: Tone.Gain;
  waveshaper: WaveshaperAudioChain | null;
  limiterGain: Tone.Gain;
  limiter: Tone.WaveShaper;
  tremolo: Tone.Tremolo | null;
  vibrato: Tone.Vibrato | null;
  chorus: Tone.Chorus | null;
  flanger: Tone.FeedbackDelay | null;
  flangerLfo: Tone.LFO | null;
  phaser: Phaser | null;
  phaserStages: number;
  phaserCenterFrequency: number;
  echo: Tone.FeedbackDelay | Tone.PingPongDelay | null;
  echoPingPong: boolean;
  maxDelay: number;
  echoReturnGain: Tone.Gain;
  duckGain: Tone.Gain;
  dryGain: Tone.Gain;
  reverbSend: Tone.Gain;
  drumReverbFadeGain: Tone.Gain;
  drumReverbTrackGain: Tone.Gain;
  outputGain: Tone.Gain;
  fadeGain: Tone.Gain;
  mixGain: Tone.Gain;
  drumInstruments: Record<string, DrumInstrument>;
  drumSignature: string;
  drumParameterSignature: string;
  drumChokeMap: Map<DrumVoiceId, DrumVoiceId[]>;
  drumRebuildTimer: number | null;
  routingSignature: string;
  voiceSignature: string;
  wavetableLfoLoop: Tone.Loop | null;
  lastAppliedPartials: number[] | null;
  preparedWavetable: ReturnType<typeof preparePartialWavetable> | null;
  modulationTrack: PresetTrackData | null;
  modulationNoteStartSeconds: number;
  /** Notes the polyphonic engine is currently holding, oldest first, for voice stealing. */
  soundingNotes: SoundingNote[];
}

const ENVELOPE_SMOOTHING_SECONDS = 0.005;
const CHOIR_FORMANT_FILTER_COUNT = 5;
/** Upper bound for the flanger delay line; the sweep never exceeds twice the 20 ms maximum base delay. */
const FLANGER_MAX_DELAY_SECONDS = 0.05;
const WAV_EXPORT_SAMPLE_RATE = 48000;

/** Reusable static spectra, keyed by waveform and normalized generator settings. */
const partialSpectrumCache = new Map<string, number[]>();
const PARTIAL_SPECTRUM_CACHE_LIMIT = 1024;

type ChoirWaveform = keyof typeof CHOIR_FORMANT_BANDS;

export interface TrackMixState {
  muted: boolean;
  soloed: boolean;
}

interface TrackScheduledEvent {
  time: number;
  duration: number;
  velocity: number;
  notes: number[];
  noteVelocities?: number[];
  drumVoiceIds?: DrumVoiceId[];
  step: number;
  order: number;
  locks?: Record<string, number | string | boolean>;
  settings?: Record<string, number | string | boolean>;
}

function buildInitialState(presetLibrary: PresetLibrary) {
  const selectedPreset = getSelectedPreset(presetLibrary);
  const draft = buildDraftFromUrl(window.location.search, selectedPreset.data);
  const selectedTrackId = draft.tracks[0]?.id ?? null;

  return {
    presetLibrary,
    selectedPresetId: selectedPreset.id,
    selectedPresetFolderId: selectedPreset.folderId,
    selectedTrackId,
    isDirty: hasUrlPresetOverrides(window.location.search) || !arePresetDataEqual(draft, selectedPreset.data),
    draft,
  };
}

export default defineComponent({
  name: 'App',
  props: {
    initialLibrary: { type: Object as PropType<PresetLibrary>, required: true },
  },
  components: {
    MasterPulseControls,
    EditableSlider,
    EditorSurface,
    DevelopmentPanel,
    ExportProgressDialog,
    HelpDialog,
    LiveAudioDialog,
    PresetManager,
    TrackStrip,
    TrackMixer,
  },
  data() {
    const initialState = buildInitialState(this.initialLibrary);
    const workspaceMedia = window.matchMedia(compactWorkspaceQuery);
    return {
      showLiveAudio: false,
      liveBuffering: readLiveBuffering() as LiveBuffering,
      bpm: initialState.draft.bpm,
      a4: initialState.draft.a4,
      masterGain: initialState.draft.masterGain,
      masterPulse: normalizeMasterPulse(initialState.draft.masterPulse),
      forte: initialState.draft.forte,
      bitmaskSequenceInput: initialState.draft.bitmaskSequenceInput,
      tracks: initialState.draft.tracks.map((track) => clonePresetTrackData(track)) as PresetTrackData[],
      studio: normalizeStudio(initialState.draft.studio) as ProjectStudio | undefined,
      developmentSchedule: null as ResolvedProject | null,
      developmentPlayer: null as Tone.Player | null,
      developmentController: null as AbortController | null,
      developmentSendCleanup: null as (() => void) | null,
      developmentEndEvent: null as number | null,
      developmentEndTimer: null as number | null,
      trackMixStates: {} as Record<string, TrackMixState>,
      selectedTrackId: initialState.selectedTrackId as string | null,
      reverbEnabled: initialState.draft.reverb.enabled,
      reverbDecay: initialState.draft.reverb.decay,
      reverbDecayCurve: initialState.draft.reverb.decayCurve,
      reverbPreDelay: initialState.draft.reverb.preDelay,
      reverbDry: initialState.draft.reverb.dry,
      reverbWet: initialState.draft.reverb.wet,
      reverbLowCut: initialState.draft.reverb.lowCut,
      reverbHighCut: initialState.draft.reverb.highCut,
      allChords: [] as string[],
      isRunning: false,
      isStarting: false,
      playbackPreparation: 'PREPARING',
      playbackErrorMessage: '',
      showPlaybackError: false,
      audioContextResumeHandler: null as (() => void) | null,
      audioSleep: null as AudioSleep | null,
      lastScheduledAudioEnd: 0,
      trackLoops: markRaw({}) as Record<string, Tone.Part<[Tone.Unit.Time, TrackScheduledEvent]>>,
      trackFadeLoops: markRaw({}) as Record<string, Tone.Part<{ time: Tone.Unit.Time }>>,
      activeTrackFades: markRaw(new Map<string, (when: number) => void>()),
      showHelp: false,
      helpTopic: null as string | null,
      trackSynths: markRaw({}) as Record<string, TrackAudioChain>,
      reverbChain: null as ReverbAudioChain | null,
      useMidiOutput: false,
      midiDevices: [] as string[],
      selectedMidiDevice: null as string | null,
      midiAccess: null as MIDIAccess | null,
      midiOutput: null as MIDIOutput | null,
      appVersion: appVersion,
      initialPresetLibrary: initialState.presetLibrary as PresetLibrary,
      isDirty: initialState.isDirty,
      showConfirmDialog: false,
      confirmDialogTitle: 'Confirm',
      confirmDialogMessage: '',
      confirmDialogConfirmLabel: 'Confirm',
      confirmDialogResolver: null as ((value: boolean) => void) | null,
      showInputDialog: false,
      inputDialogTitle: 'Input',
      inputDialogLabel: 'Value',
      inputDialogConfirmLabel: 'Save',
      inputDialogValue: '',
      inputDialogResolver: null as ((value: string | null) => void) | null,
      showAppNotice: false,
      appNoticeMessage: '',
      appNoticeColor: 'info',
      isExporting: false,
      exportFormat: null as 'midi' | 'wav' | null,
      exportProgress: 0,
      exportStatus: '',
      wavExportController: null as AbortController | null,
      transportMenuOpen: false,
      workspaceMedia,
      compactWorkspace: workspaceMedia.matches,
      inspectorOpen: !workspaceMedia.matches,
      editorInspectorOpen: false,
      workspaceMode: 'split' as WorkspaceMode,
      previousWorkspaceMode: 'split' as Exclude<WorkspaceMode, 'editor'>,
      splitOverride: null as number | null,
      splitDragOffset: 0,
      mainView: 'arrangement',
      dockView: 'editor',
      timelineZoom: 1,
      playbackSeconds: 0,
      playbackBeats: 0,
      playbackOrigin: 0,
      playbackTimer: null as number | null,
      playbackGeneration: 0,
      rebuildTrackLoopsTimer: null as number | null,
    };
  },
  watch: {
    isRunning(running: boolean) {
      if (this.playbackTimer !== null) window.clearInterval(this.playbackTimer);
      this.playbackTimer = null;
      this.playbackSeconds = 0;
      this.playbackBeats = 0;
      if (running) {
        this.playbackOrigin = Tone.now();
        this.playbackTimer = window.setInterval(() => {
          const context = Tone.getContext();
          if (this.developmentPlayer) {
            this.playbackSeconds = Math.max(0, context.currentTime - this.playbackOrigin);
            return;
          }
          const transport = context.transport;
          const loopBeats = this.loopDurationSeconds * this.bpm / 60;
          const beats = transport.getTicksAtTime(context.currentTime) / transport.PPQ;
          this.playbackBeats = this.developmentSchedule ? beats : beats % loopBeats;
          this.playbackSeconds = this.developmentSchedule ? transport.getSecondsAtTime(context.currentTime)
            : this.playbackBeats * 60 / transport.bpm.getValueAtTime(context.currentTime);
        }, 60);
      }
    },
  },
  computed: {
    activeWorkspaceMode(): WorkspaceMode {
      return this.compactWorkspace && this.workspaceMode === 'split' ? 'overview' : this.workspaceMode;
    },
    inspectorVisible(): boolean {
      return this.activeWorkspaceMode === 'editor' ? this.editorInspectorOpen : this.inspectorOpen;
    },
    splitPercentage(): number {
      return this.splitOverride ?? (this.mainView === 'mixer' ? 52 : 44);
    },
    transportPosition(): string {
      const milliseconds = Math.max(0, Math.floor(this.playbackSeconds * 1000));
      const minutes = String(Math.floor(milliseconds / 60000)).padStart(2, '0');
      const seconds = String(Math.floor(milliseconds / 1000) % 60).padStart(2, '0');
      return `${minutes}:${seconds}.${String(milliseconds % 1000).padStart(3, '0')}`;
    },
    playheadProgress(): number {
      const position = this.developmentPlayer ? this.playbackSeconds : this.playbackBeats * 60 / this.bpm;
      return Math.min(1, position / this.loopDurationSeconds);
    },
    pitchClassNames(): string[] {
      return (PCS12.parseForte(this.forte)?.asSequence() ?? []).map(n => ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n]);
    },
    selectedTrackScale(): number[] {
      const count = PCS12.parseForte(this.forte)?.getK() ?? 0;
      return this.scale.slice((this.currentTrack?.octave ?? 0) * count);
    },
    currentTrack(): PresetTrackData | null {
      return this.tracks.find((track) => track.id === this.selectedTrackId) ?? this.tracks[0] ?? null;
    },
    reverbSettings() {
      return {
        enabled: this.reverbEnabled,
        decay: this.reverbDecay,
        decayCurve: this.reverbDecayCurve,
        preDelay: this.reverbPreDelay,
        dry: this.reverbDry,
        wet: this.reverbWet,
        lowCut: this.reverbLowCut,
        highCut: this.reverbHighCut,
      };
    },
    noteRange(): { min: number, max: number } {
      const allNotes = this.allTrackActualNotes.flatMap((entry) => entry.notes.flat());
      if (allNotes.length === 0) return { min: 0, max: 127 };
      const min = Math.min(...allNotes);
      const max = Math.max(...allNotes);
      // Add some padding
      const padding = Math.max(3, Math.floor((max - min) * 0.1));
      return { 
        min: Math.max(0, min - padding), 
        max: Math.min(127, max + padding) 
      };
    },
    scale(): number[] {
      const s = PCS12.parseForte(this.forte);
      const p = s?.asSequence() ?? [];
      const o: number[] = [];
      
      for (const n of p) {
        for (let i = 0; i <= 10; i += 1) {
          const t = n + (12 * i);
          if(t < 128) o.push(t);
        }
      }
      o.sort((a, b) => a - b);
      return o; 
    },
    allTrackActualNotes(): Array<{ track: PresetTrackData; notes: number[][]; noteVelocities?: number[][]; drumVoiceIds?: DrumVoiceId[][]; trackIndex: number }> {
      return this.tracks.map((track, trackIndex) => {
        if (track.trackKind === 'rhythmic') {
          const rhythmSteps = this.getRhythmSteps(track);
          return {
            track,
            trackIndex,
            notes: rhythmSteps.map((step) => step.map((hit) => hit.midi)),
            noteVelocities: rhythmSteps.map((step) => step.map((hit) => hit.velocity)),
            drumVoiceIds: rhythmSteps.map((step) => step.map((hit) => hit.voiceId)),
          };
        }

        return {
          track,
          trackIndex,
          notes: this.computeActualNotes(track),
        };
      });
    },
    /**
     * Deep-clones + normalizes the whole preset, so it is cached instead of being
     * rebuilt on every render of the template that passes it to the preset manager.
     */
    draftData(): PresetData {
      return this.getDraftData();
    },
    activationMasks(): bigint[] {
      return parseBitmaskSequenceInput(this.bitmaskSequenceInput).masks;
    },
    /** Scheduled parts resolve their live track per event; a map keeps that O(1). */
    trackById(): Map<string, PresetTrackData> {
      return new Map(this.tracks.map((track) => [track.id, track]));
    },
    /**
     * Solo/mute resolution is consulted for every scheduled event, so it is resolved
     * once per mix-state change instead of rescanning every track per note.
     */
    audibleTrackIds(): Set<string> {
      const anySoloed = this.tracks.some((track) => this.trackMixStates[track.id]?.soloed);
      const audible = new Set<string>();
      for (const track of this.tracks) {
        const state = this.trackMixStates[track.id];
        if (!state?.muted && (!anySoloed || state?.soloed)) {
          audible.add(track.id);
        }
      }
      return audible;
    },
    loopDurationSeconds(): number {
      return this.getLoopDurationSecondsFromTrackLengths();
    },
    timelineEvents(): Record<string, ScheduledEvent[]> {
      if (usesDevelopment({ tracks: this.tracks, studio: this.studio })) {
        const resolved = resolveProjectEventsWithScale(this.draftData, this.scale, PCS12.parseForte(this.forte)?.getK() ?? 0);
        return Object.fromEntries(resolved.tracks.map(({ track, events }) => [track.id, events]));
      }
      return Object.fromEntries(this.allTrackActualNotes.map(({ track, notes, noteVelocities, drumVoiceIds, trackIndex }) => [
        track.id, buildLegacyTrackEvents({ track, quant: this.getTrackQuant(track), actualNotes: notes, noteVelocities, drumVoiceIds },
          this.bpm, this.loopDurationSeconds, trackIndex, this.activationMasks),
      ]));
    },
  },
  methods: {
    updateWorkspaceSize(event: MediaQueryListEvent) {
      this.compactWorkspace = event.matches;
    },
    setWorkspaceMode(mode: WorkspaceMode) {
      if (mode === this.workspaceMode) return;
      if (mode === 'editor' && this.workspaceMode !== 'editor') {
        this.previousWorkspaceMode = this.workspaceMode;
        this.editorInspectorOpen = false;
      }
      const active = document.activeElement;
      const panels = [this.$refs.overviewPanel, this.$refs.editorPanel, this.$refs.inspectorPanel];
      const focusedPanel = panels.find(panel => (panel as HTMLElement)?.contains(active)) as HTMLElement | undefined;
      this.workspaceMode = mode;
      this.$nextTick(() => {
        if (focusedPanel && !focusedPanel.getClientRects().length) {
          (this.$refs.workspaceModes as HTMLElement)?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
        }
        if (this.compactWorkspace) this.revealWorkspacePanel(this.$refs.workspaceLayout as HTMLElement);
      });
    },
    toggleInspector() {
      if (this.activeWorkspaceMode === 'editor') this.editorInspectorOpen = !this.editorInspectorOpen;
      else this.inspectorOpen = !this.inspectorOpen;
      if (this.compactWorkspace) {
        this.$nextTick(() => {
          const panel = this.inspectorVisible ? this.$refs.inspectorPanel : this.$refs.workspaceLayout;
          this.revealWorkspacePanel(panel as HTMLElement);
        });
      }
    },
    revealWorkspacePanel(panel: HTMLElement) {
      const transport = this.$refs.transportBar as HTMLElement;
      const top = panel.getBoundingClientRect().top;
      if (top < transport.offsetHeight || top >= window.innerHeight) {
        window.scrollBy(0, top - transport.offsetHeight);
      }
    },
    setSplitPercentage(percentage: number) {
      this.splitOverride = Math.max(minOverviewShare, Math.min(maxOverviewShare, Math.round(percentage)));
    },
    startSplitDrag(event: PointerEvent) {
      if (event.button !== 0 || !event.isPrimary) return;
      const divider = event.currentTarget as HTMLElement;
      this.splitDragOffset = event.clientY - divider.getBoundingClientRect().top;
      divider.setPointerCapture(event.pointerId);
      divider.focus({ preventScroll: true });
    },
    moveSplitDrag(event: PointerEvent) {
      const divider = event.currentTarget as HTMLElement;
      if (!divider.hasPointerCapture(event.pointerId)) return;
      const overview = (this.$refs.overviewPanel as HTMLElement).getBoundingClientRect();
      const editor = (this.$refs.editorPanel as HTMLElement).getBoundingClientRect();
      this.setSplitPercentage((event.clientY - this.splitDragOffset - overview.top) / (overview.height + editor.height) * 100);
    },
    resizeSplitWithKey(event: KeyboardEvent) {
      const sizes: Record<string, number> = {
        ArrowUp: this.splitPercentage - 2,
        ArrowDown: this.splitPercentage + 2,
        Home: minOverviewShare,
        End: maxOverviewShare,
      };
      if (!Object.hasOwn(sizes, event.key)) return;
      event.preventDefault();
      this.setSplitPercentage(sizes[event.key]);
    },
    openHelp(topic: string | null = null) {
      this.helpTopic = topic;
      this.showHelp = true;
    },
    openContextHelp() {
      const topic = this.dockView === 'editor'
        ? (this.$refs.trackEditor as InstanceType<typeof EditorSurface> | undefined)?.currentHelpTopic()
        : dockHelpTopics[this.dockView];
      this.openHelp(topic ?? 'workspace');
    },
    navigateFromHelp(target: NonNullable<HelpTopic['target']>) {
      if (target.kind === 'editor') this.openEditor(target.value);
      else this.openDock(target.value);
    },
    openDock(view: string) {
      this.dockView = view;
      if (this.activeWorkspaceMode === 'overview') this.setWorkspaceMode('editor');
    },
    openEditor(tab: string) {
      this.openDock('editor');
      this.$nextTick(() => {
        (this.$refs.trackEditor as InstanceType<typeof EditorSurface> | undefined)?.setControlTab(tab);
      });
    },
    editTrackPattern(id: string, pattern: string) {
      this.handleTrackSelection(id);
      this.openEditor('sequence');
      this.$nextTick(() => (this.$refs.trackEditor as InstanceType<typeof EditorSurface> | undefined)?.setSequencePattern(pattern));
    },
    editMixerInstrument(id: string) {
      this.handleTrackSelection(id);
      this.openEditor(this.useMidiOutput ? 'playback' : this.currentTrack?.trackKind === 'rhythmic' ? 'drum-sounds' : 'generator');
    },
    setTrackGain(id: string, gain: number) {
      const track = this.tracks.find(track => track.id === id);
      if (track) this.handleTrackDraftChange({ ...track, gain });
    },
    setTempo(event: Event) {
      const input = event.target as HTMLInputElement;
      const value = Number(input.value);
      const bpm = Math.max(1, Math.min(499, Math.round(value)));
      if (input.value && Number.isFinite(value) && bpm !== this.bpm && !this.isStarting && !this.developmentPlayer) {
        this.bpm = bpm;
        const context = Tone.getContext();
        // The clock has already queued audio through its lookahead window.
        // Change rate beyond that window, with room for sub-tick callbacks.
        const transport = context.transport;
        const now = context.now();
        const tick = transport.getTicksAtTime(now);
        const when = this.isRunning
          ? now + transport.bpm.getDurationOfTicks(Math.ceil(tick) + 1 - tick, now) : now;
        transport.bpm.cancelScheduledValues(when).setValueAtTime(bpm, when);
        void setMasterPulse(getMasterBus(), this.masterPulse, bpm, when).catch(error => {
          this.showPlaybackErrorMessage(`Master Pulse could not start: ${String(error)}`);
        });
        if (!this.useMidiOutput) {
          for (const track of this.tracks) {
            const chain = this.trackSynths[track.id];
            if (chain) this.updateTrackTempoEffects(track, chain, when);
          }
          for (const retime of this.activeTrackFades.values()) retime(when);
        }
        this.refreshDirtyState();
      }
      input.value = String(this.bpm);
    },
    async restartPlayback() {
      const playing = this.isRunning;
      this.stopSequencer();
      if (playing) await this.startSequencer();
    },
    handleWorkspaceKey(event: KeyboardEvent) {
      if (event.key === 'F1' && !event.repeat && !event.defaultPrevented && !document.querySelector('.v-overlay--active')) {
        event.preventDefault();
        this.openContextHelp();
        return;
      }
      const target = event.target as HTMLElement | null;
      if (event.code !== 'Space' || event.repeat || event.altKey || event.ctrlKey || event.metaKey
        || target?.closest('input, textarea, select, button, [role="button"], [role="combobox"], [role="slider"], [role="tab"], [contenteditable="true"], .v-overlay--active')
        || this.showHelp || this.showLiveAudio || this.showConfirmDialog || this.showInputDialog || this.isExporting
        || document.querySelector('.v-overlay--active')) return;
      event.preventDefault();
      void this.toggleSequencer();
    },
    getTrackQuant(track: PresetTrackData): number {
      return 60.0 / (this.bpm * track.denominator);
    },
    getTrackBarSeconds(track: PresetTrackData): number {
      return track.numerator * (60.0 / this.bpm);
    },
    getTrackDelaySeconds(track: PresetTrackData): number {
      return track.delay * this.getTrackBarSeconds(track);
    },
    getTrackPatternDuration(track: PresetTrackData, trackNotes: number[][]): number {
      return trackNotes.length * this.getTrackQuant(track);
    },
    getTrackRepeatDuration(track: PresetTrackData, trackNotes: number[][]): number {
      return this.getTrackPatternDuration(track, trackNotes)
        + (track.paddingBefore + track.paddingAfter) * this.getTrackBarSeconds(track);
    },
    getTrackTotalDuration(track: PresetTrackData, trackNotes: number[][]): number {
      if (track.development?.enabled && track.development.sections.length) return trackDurationBeats(track) * 60 / this.bpm;
      return this.getTrackDelaySeconds(track) + track.repeats * this.getTrackRepeatDuration(track, trackNotes);
    },
    getLoopDurationSecondsFromTrackLengths(): number {
      if (usesDevelopment({ tracks: this.tracks, studio: this.studio })) {
        return Math.max(1e-9, ...this.tracks.map(trackDurationBeats)) * 60 / this.bpm;
      }
      const entries = this.allTrackActualNotes.filter((entry) => entry.notes.length > 0);
      if (entries.length === 0) {
        return 1;
      }

      const maxDuration = Math.max(
        ...entries.map((entry) => this.getTrackTotalDuration(entry.track, entry.notes)),
      );

      return Math.max(this.getTrackQuant(entries[0].track), maxDuration);
    },
    parseSequence(sequenceInput: string): number[] {
      return sequenceInput
        .trim()
        .split(/\s+/)
        .map((n: string) => Number.parseInt(n.trim(), 10))
        .filter((n: number) => !Number.isNaN(n));
    },
    getRhythmSteps(track: PresetTrackData): RhythmHit[][] {
      return decodeRhythmSequence(track.sequenceInput, track.drumLanes, track.drumVelocityBits);
    },
    computeActualNotes(track: PresetTrackData): number[][] {
      if (track.trackKind === 'rhythmic') {
        return this.getRhythmSteps(track).map((step) => step.map((hit) => hit.midi));
      }

      const s = PCS12.parseForte(this.forte);
      if (!s) {
        return [];
      }

      const k = s.getK() ?? 0;
      const sequence = this.parseSequence(track.sequenceInput);

      return sequence.map((n: number) => {
        const bits = Math.abs(n).toString(2).split('').reverse();
        const sign = Math.sign(n) || 1;

        return this.scale.filter((_, idx) => {
          const bitIndex = sign * (idx - track.octave * k);
          return bitIndex >= 0 && bitIndex < bits.length && bits[bitIndex] === '1';
        });
      });
    },
    handleTrackSelection(nextTrackId: string | null) {
      if (!nextTrackId) {
        return;
      }

      this.selectedTrackId = nextTrackId;
    },
    buildUniqueTrackName(baseName: string, excludedTrackId?: string): string {
      const existingNames = new Set(
        this.tracks
          .filter((track) => track.id !== excludedTrackId)
          .map((track) => track.name),
      );
      const sanitizedBaseName = sanitizeTrackName(baseName, this.tracks.length);
      if (!existingNames.has(sanitizedBaseName)) {
        return sanitizedBaseName;
      }

      let suffix = 2;
      while (existingNames.has(`${sanitizedBaseName} (${suffix})`)) {
        suffix += 1;
      }

      return `${sanitizedBaseName} (${suffix})`;
    },
    nextTrackChannel(): number {
      const used = new Set(this.tracks.map((track) => track.midiChannel));
      for (let channel = 1; channel <= 16; channel += 1) {
        if (!used.has(channel)) {
          return channel;
        }
      }
      return 1;
    },
    addTrack(trackKind: TrackKind = 'melodic') {
      const nextTrack = normalizePresetTrackData({
        ...DEFAULT_PRESET_TRACK_DATA,
        id: undefined,
        trackKind,
        name: this.buildUniqueTrackName(trackKind === 'rhythmic' ? `Rhythm ${this.tracks.length + 1}` : `Track ${this.tracks.length + 1}`),
        sequenceInput: '',
        midiChannel: trackKind === 'rhythmic' ? 10 : this.nextTrackChannel(),
      }, this.tracks.length);

      this.tracks = [...this.tracks, nextTrack];
      this.trackMixStates = {
        ...this.trackMixStates,
        [nextTrack.id]: { muted: false, soloed: false },
      };
      this.selectedTrackId = nextTrack.id;
      this.handleDraftChange();
    },
    duplicateTrack(trackId: string) {
      const sourceTrack = this.tracks.find((track) => track.id === trackId);
      if (!sourceTrack) {
        return;
      }

      const sourceIndex = this.tracks.findIndex((track) => track.id === trackId);
      const duplicatedTrack = normalizePresetTrackData({
        ...clonePresetTrackData(sourceTrack),
        id: undefined,
        name: this.buildUniqueTrackName(`${sourceTrack.name} (copy)`),
      }, this.tracks.length);

      this.tracks = [
        ...this.tracks.slice(0, sourceIndex + 1),
        duplicatedTrack,
        ...this.tracks.slice(sourceIndex + 1),
      ];
      this.trackMixStates = {
        ...this.trackMixStates,
        [duplicatedTrack.id]: { muted: false, soloed: false },
      };
      this.selectedTrackId = duplicatedTrack.id;
      this.handleDraftChange();
    },
    reorderTracks(sourceTrackId: string, targetTrackId: string) {
      const sourceIndex = this.tracks.findIndex((track) => track.id === sourceTrackId);
      const targetIndex = this.tracks.findIndex((track) => track.id === targetTrackId);
      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) {
        return;
      }

      const reorderedTracks = [...this.tracks];
      const [movedTrack] = reorderedTracks.splice(sourceIndex, 1);
      reorderedTracks.splice(targetIndex, 0, movedTrack);
      this.tracks = reorderedTracks;
      this.handleDraftChange();
    },
    handleTrackNameInput(trackId: string, nextName: string) {
      this.tracks = this.tracks.map((track) => track.id === trackId ? { ...track, name: nextName } : track);
      this.refreshDirtyState();
    },
    commitTrackName(trackId: string) {
      const track = this.tracks.find((entry) => entry.id === trackId);
      if (!track) {
        return;
      }

      const nextName = this.buildUniqueTrackName(track.name, track.id);
      this.tracks = this.tracks.map((entry) => entry.id === trackId ? { ...entry, name: nextName } : entry);
      this.refreshDirtyState();
    },
    async removeTrack(trackId: string) {
      const trackToRemove = this.tracks.find((track) => track.id === trackId);
      if (!trackToRemove || this.tracks.length <= 1) {
        return;
      }

      const confirmed = await this.askForConfirmation('Delete Track', `Delete track "${trackToRemove.name}"?`, 'Delete');
      if (!confirmed) {
        return;
      }

      const removedIndex = this.tracks.findIndex((track) => track.id === trackId);
      const nextTracks = this.tracks.filter((track) => track.id !== trackId);
      this.tracks = nextTracks;
      const nextTrackMixStates: Record<string, TrackMixState> = {};
      for (const track of nextTracks) {
        const state = this.trackMixStates[track.id];
        if (state) {
          nextTrackMixStates[track.id] = state;
        }
      }
      this.trackMixStates = nextTrackMixStates;
      if (this.selectedTrackId === trackId) {
        this.selectedTrackId = nextTracks[Math.max(0, removedIndex - 1)]?.id ?? nextTracks[0]?.id ?? null;
      }
      this.handleDraftChange();
    },
    getTrackMixState(trackId: string): TrackMixState {
      return this.trackMixStates[trackId] ?? { muted: false, soloed: false };
    },
    isTrackMuted(trackId: string): boolean {
      return this.getTrackMixState(trackId).muted;
    },
    isTrackSoloed(trackId: string): boolean {
      return this.getTrackMixState(trackId).soloed;
    },
    isTrackAudible(trackId: string): boolean {
      return this.audibleTrackIds.has(trackId);
    },
    applyTrackMixState(track: PresetTrackData, chain: TrackAudioChain) {
      const audible = this.isTrackAudible(track.id);
      chain.mixGain.gain.value = audible ? 1 : 0;
      chain.drumReverbTrackGain.gain.value = audible ? this.dbToGain(track.gain) : 0;
    },
    updateTrackMixStates() {
      for (const track of this.tracks) {
        const chain = this.trackSynths[track.id];
        if (chain) {
          this.applyTrackMixState(track, chain);
        }
      }
    },
    toggleTrackMuted(trackId: string) {
      if (this.developmentPlayer || this.developmentController) this.stopSequencer();
      const state = this.getTrackMixState(trackId);
      this.trackMixStates = {
        ...this.trackMixStates,
        [trackId]: { ...state, muted: !state.muted },
      };
      this.updateTrackMixStates();
      this.scheduleTrackLoopRebuild();
    },
    toggleTrackSoloed(trackId: string) {
      if (this.developmentPlayer || this.developmentController) this.stopSequencer();
      const state = this.getTrackMixState(trackId);
      this.trackMixStates = {
        ...this.trackMixStates,
        [trackId]: { ...state, soloed: !state.soloed },
      };
      this.updateTrackMixStates();
      this.scheduleTrackLoopRebuild();
    },
    async removeCurrentTrack() {
      const currentTrack = this.currentTrack;
      if (!currentTrack || this.tracks.length <= 1) {
        return;
      }

      await this.removeTrack(currentTrack.id);
    },
    async renameCurrentTrack() {
      const currentTrack = this.currentTrack;
      if (!currentTrack) {
        return;
      }

      const suggestedName = this.buildUniqueTrackName(currentTrack.name, currentTrack.id);
      const requestedName = await this.askForTextInput({
        title: `Rename ${currentTrack.name}`,
        label: 'Track name',
        initialValue: suggestedName,
        confirmLabel: 'Rename',
      });
      if (requestedName === null) {
        return;
      }

      const nextName = this.buildUniqueTrackName(requestedName, currentTrack.id);
      if (nextName === currentTrack.name) {
        return;
      }

      this.tracks = this.tracks.map((track) => track.id === currentTrack.id ? { ...track, name: nextName } : track);
      this.handleDraftChange();
    },
    showNotice(message: string, color: 'info' | 'success' | 'warning' | 'error' = 'info') {
      this.appNoticeMessage = message;
      this.appNoticeColor = color;
      this.showAppNotice = true;
    },
    askForConfirmation(title: string, message: string, confirmLabel = 'Confirm'): Promise<boolean> {
      this.confirmDialogTitle = title;
      this.confirmDialogMessage = message;
      this.confirmDialogConfirmLabel = confirmLabel;
      this.showConfirmDialog = true;

      return new Promise((resolve) => {
        this.confirmDialogResolver = resolve;
      });
    },
    resolveConfirmDialog(value: boolean) {
      const resolver = this.confirmDialogResolver;
      this.confirmDialogResolver = null;
      this.showConfirmDialog = false;
      resolver?.(value);
    },
    askForTextInput(options: { title: string; label: string; initialValue: string; confirmLabel?: string }): Promise<string | null> {
      this.inputDialogTitle = options.title;
      this.inputDialogLabel = options.label;
      this.inputDialogValue = options.initialValue;
      this.inputDialogConfirmLabel = options.confirmLabel ?? 'Save';
      this.showInputDialog = true;

      return new Promise((resolve) => {
        this.inputDialogResolver = resolve;
      });
    },
    resolveInputDialog(submit: boolean) {
      const resolver = this.inputDialogResolver;
      this.inputDialogResolver = null;
      const value = submit ? this.inputDialogValue.trim() : null;
      this.showInputDialog = false;
      resolver?.(value && value.length > 0 ? value : null);
      this.inputDialogValue = '';
    },
    handleTrackDraftChange(nextTrack: PresetTrackData) {
      this.invalidateDevelopmentPlayback();
      const targetTrack = this.tracks.find(track => track.id === nextTrack.id);
      const previousTrack = targetTrack ? clonePresetTrackData(targetTrack) : null;
      const normalizedTrack = normalizePresetTrackData(nextTrack);
      this.tracks = this.tracks.map((track) => track.id === normalizedTrack.id ? normalizedTrack : track);
      const updatedTrack = this.tracks.find(track => track.id === normalizedTrack.id);
      this.refreshDirtyState();

      if (!updatedTrack) {
        return;
      }

      if (this.isRunning && previousTrack && this.didTrackTimingChange(previousTrack, updatedTrack)) {
        this.scheduleTrackLoopRebuild();
      }

      this.updateSynths(updatedTrack.id, false);
    },
    getTrackVelocity(notes: number[], velocityMultiplier: number): number {
      if (notes.length === 0) {
        return 0;
      }
      return Math.min(1, 0.5 * Math.sqrt(1.0 / notes.length) * velocityMultiplier);
    },
    buildTrackEvents(
      track: PresetTrackData,
      trackNotes: number[][],
      totalLoopDuration: number,
      trackIndex = 0,
      noteVelocities?: number[][],
      drumVoiceIds?: DrumVoiceId[][],
    ): TrackScheduledEvent[] {
      if (this.developmentSchedule?.tracks[trackIndex]?.track.id === track.id) {
        return this.developmentSchedule.tracks[trackIndex].events.map(event => ({ ...event, step: event.step ?? 0 }));
      }
      return buildLegacyTrackEvents({ track, quant: this.getTrackQuant(track), actualNotes: trackNotes,
        noteVelocities, drumVoiceIds }, this.bpm, totalLoopDuration, trackIndex, this.activationMasks)
        .map(event => ({ ...event, step: event.step ?? 0 }));
    },
    handleBitmaskSequenceInput(nextValue: string) {
      this.invalidateDevelopmentPlayback();
      this.bitmaskSequenceInput = nextValue;
      this.refreshDirtyState();
      if (this.isRunning) {
        this.scheduleTrackLoopRebuild();
      }
    },
    midiToFrequency(midi: number): number {
      return this.a4 * Math.pow(2, (midi - 69) / 12);
    },
    dbToGain(db: number): number {
      return Math.pow(10, db / 20);
    },
    clampNormalRange(value: number): number {
      return Math.max(0, Math.min(1, value));
    },
    didTrackTimingChange(previous: PresetTrackData, next: PresetTrackData): boolean {
      return previous.numerator !== next.numerator
        || previous.denominator !== next.denominator
        || previous.phase !== next.phase
        || previous.delay !== next.delay
        || previous.fadeIn !== next.fadeIn
        || previous.fadeOut !== next.fadeOut
        || previous.paddingBefore !== next.paddingBefore
        || previous.paddingAfter !== next.paddingAfter
        || previous.repeats !== next.repeats
        || previous.sequenceInput !== next.sequenceInput
        || previous.octave !== next.octave
        || previous.lengthFactor !== next.lengthFactor
        || previous.lengthOffset !== next.lengthOffset
        || previous.velocityMultiplier !== next.velocityMultiplier
        || previous.timeWarpEnabled !== next.timeWarpEnabled
        || previous.timeWarpCurve !== next.timeWarpCurve
        || previous.timeWarpExpression !== next.timeWarpExpression
        || previous.timeWarpRepeats !== next.timeWarpRepeats
        || previous.timeWarpAmount !== next.timeWarpAmount
        || previous.timeWarpQuantize !== next.timeWarpQuantize
        || previous.timeWarpNoteLengths !== next.timeWarpNoteLengths
        || previous.trackKind !== next.trackKind
        || previous.drumVelocityBits !== next.drumVelocityBits
        || previous.drumLanes.map((lane) => `${lane.voiceId}:${lane.xorGroup}`).join(',')
          !== next.drumLanes.map((lane) => `${lane.voiceId}:${lane.xorGroup}`).join(',');
    },
    chokeDrumXorGroup(
      chain: TrackAudioChain,
      voiceId: DrumVoiceId | undefined,
      time: number,
    ) {
      if (!voiceId) {
        return;
      }
      const members = chain.drumChokeMap.get(voiceId);
      if (!members) {
        return;
      }
      for (const otherVoiceId of members) {
        chain.drumInstruments[otherVoiceId]?.choke(time);
      }
    },
    dbToWetMix(db: number): number {
      return this.clampNormalRange(this.dbToGain(db));
    },
    setWavExportProgress(progress: number, status: string) {
      if (this.wavExportController?.signal.aborted) return;
      this.exportProgress = progress < 0 ? -1 : Math.max(0, Math.min(100, Math.round(progress)));
      this.exportStatus = status;
    },
    startExport(format: 'midi' | 'wav', status: string) {
      this.isExporting = true;
      this.exportFormat = format;
      this.exportProgress = 0;
      this.exportStatus = status;
    },
    finishExport() {
      this.wavExportController = null;
      this.isExporting = false;
      this.exportFormat = null;
      this.exportProgress = 0;
      this.exportStatus = '';
    },
    cancelWavExport() {
      this.wavExportController?.abort();
      this.exportStatus = 'Cancelling WAV export...';
    },
    getRenderDurationSeconds(): number {
      const echoTrail = Math.max(
        0,
        ...this.tracks.map((track) => track.echoEnabled ? this.getEchoDelaySeconds(track.echoDelay) * (1 + track.echoFeedback * 8) : 0),
      );
      const releaseTrail = Math.max(0, ...this.tracks.map((track) => Math.max(track.release, track.pitchEnvelopeRelease)));
      const hasReverbSend = this.reverbEnabled && this.reverbWet > -96 && this.tracks.some((track) => track.reverbWet > -96);
      const reverbTrail = hasReverbSend ? this.reverbPreDelay + this.reverbDecay : 0;
      return this.getLoopDurationSecondsFromTrackLengths() + Math.max(2, releaseTrail, echoTrail, reverbTrail);
    },
    trackOfflineRenderProgress(
      offlineContext: Tone.OfflineContext,
      renderDuration: number,
      onProgress: (ratio: number) => void | Promise<void>,
      signal?: AbortSignal,
    ) {
      const contextProxy = offlineContext.rawContext as unknown as {
        suspend?: (when: number) => Promise<void>;
        resume?: () => Promise<void>;
        _nativeOfflineAudioContext?: OfflineAudioContext;
      };
      const rawContext = contextProxy._nativeOfflineAudioContext ?? contextProxy;
      const suspend = rawContext.suspend;
      const resume = rawContext.resume;
      if (typeof suspend !== 'function' || typeof resume !== 'function') {
        return;
      }

      // OfflineAudioContext only accepts suspend times aligned to 128-sample
      // render quanta, so quantize each checkpoint before scheduling it.
      const sampleRate = offlineContext.sampleRate;
      const quantum = 128 / sampleRate;
      const steps = 40;
      const totalQuanta = Math.floor(renderDuration / quantum);

      for (let step = 1; step < steps; step += 1) {
        const quantumIndex = Math.floor((totalQuanta * step) / steps);
        if (quantumIndex <= 0 || quantumIndex >= totalQuanta) {
          continue;
        }

        const ratio = step / steps;
        suspend.call(rawContext, quantumIndex * quantum).then(() => {
          // A cancelled native render stays suspended while its graph is disposed.
          if (signal?.aborted) return;
          try {
            void onProgress(ratio);
          } finally {
            if (signal?.aborted) return;
            return resume.call(rawContext);
          }
        }).catch(() => {
          // Ignore checkpoints the browser refuses to schedule.
        });
      }
    },
    async renderMixWav(signal?: AbortSignal): Promise<Uint8Array> {
      if (usesDevelopment(this.getDraftData()) || this.tracks.some(t => t.sidechain.source)) {
        const rendered = await renderBrowserDevelopment(this.getDraftData(), { signal,
          onProgress: p => this.setWavExportProgress(5 + 80 * p.completed / p.total, p.stage) });
        return encodeWavInWorker(rendered.channels, rendered.sampleRate, { signal });
      }
      signal?.throwIfAborted();
      this.setWavExportProgress(8, 'Preparing render...');
      await this.$nextTick();
      signal?.throwIfAborted();

      const loopDuration = this.getLoopDurationSecondsFromTrackLengths();
      const renderDuration = this.getRenderDurationSeconds();
      const allTrackNotes = this.allTrackActualNotes;
      this.setWavExportProgress(22, 'Scheduling tracks...');

      const SCHEDULE_PROGRESS_START = 22;
      const RENDER_PROGRESS_START = 35;
      const RENDER_PROGRESS_END = 82;
      const ENCODE_PROGRESS_START = 85;
      const ENCODE_PROGRESS_END = 99;

      const schedulableTracks = allTrackNotes.filter((entry) => entry.notes.length > 0);
      let scheduledTracks = 0;

      const liveReverbChain = this.reverbChain;
      const liveTrackSynths = this.trackSynths;
      let offlineReverbChain: ReverbAudioChain | null = null;
      let offlineContextRef: Tone.OfflineContext | null = null;
      const offlineTrackChains: TrackAudioChain[] = [];
      let rendered: unknown;
      try {
        // Every voice must exist before startRendering(): Tone builds the native render
        // graph at that point, so anything scheduled later is silently left out.
        rendered = await renderOfflineAudio(async (offlineContext) => {
          await prepareProjectGenerators(offlineContext, schedulableTracks.map(entry => entry.track), this.studio?.assets ?? []);
          try {
            this.trackOfflineRenderProgress(offlineContext, renderDuration, (ratio) => {
              this.setWavExportProgress(
                RENDER_PROGRESS_START + (RENDER_PROGRESS_END - RENDER_PROGRESS_START) * ratio,
                'Rendering audio...',
              );
            }, signal);

            this.reverbChain = null;
            this.trackSynths = markRaw({});
            offlineContextRef = offlineContext;
            setMasterGainDb(getMasterBus(offlineContext), this.masterGain);
            await setMasterPulse(getMasterBus(offlineContext), this.masterPulse, this.bpm);
            this.updateReverbChain();
            offlineReverbChain = this.reverbChain;

            offlineContext.transport.stop();
            offlineContext.transport.seconds = 0;

            for (const entry of schedulableTracks) {
              scheduledTracks += 1;
              this.setWavExportProgress(
                SCHEDULE_PROGRESS_START
                  + (RENDER_PROGRESS_START - SCHEDULE_PROGRESS_START) * (scheduledTracks / schedulableTracks.length),
                'Scheduling tracks...',
              );

              const events = this.buildTrackEvents(
                entry.track,
                entry.notes,
                loopDuration,
                entry.trackIndex,
                entry.noteVelocities,
                entry.drumVoiceIds,
              );
              if (events.length === 0) {
                continue;
              }

              const chain = this.createTrackAudioChain({
                echoPingPong: entry.track.echoPingPong,
                maxDelay: this.getTrackEchoMaxDelay(entry.track),
                phaserStages: entry.track.phaserStages,
                phaserCenterFrequency: this.midiToFrequency(entry.track.phaserCenter),
              });
              offlineTrackChains.push(chain);
              this.trackSynths[`offline-${entry.track.id}`] = chain;
              this.updateTrackChainSettings(entry.track, chain);
              const trackStartTime = this.getTrackDelaySeconds(entry.track);
              // Continuous sources can start while the offline graph is being built.
              if (trackStartTime > 0) {
                chain.fadeGain.gain.setValueAtTime(0, 0);
                chain.drumReverbFadeGain.gain.setValueAtTime(0, 0);
              }
              this.scheduleTrackFadeEnvelope(
                entry.track,
                entry.notes,
                chain.fadeGain.gain,
                trackStartTime,
                chain.drumReverbFadeGain.gain,
              );

              for (const event of events) {
                offlineContext.transport.schedule((time) => {
                  this.scheduleFilterEnvelope(entry.track, event.notes, time, event.duration, chain);
                  if (entry.track.trackKind === 'rhythmic') {
                    const noteVelocities = event.noteVelocities ?? event.notes.map(() => event.velocity);
                    for (let noteIndex = 0; noteIndex < event.notes.length; noteIndex += 1) {
                      const voiceId = event.drumVoiceIds?.[noteIndex];
                      const instrument = voiceId ? chain.drumInstruments[voiceId] : undefined;
                      this.chokeDrumXorGroup(chain, voiceId, time);
                      instrument?.trigger(time, noteVelocities[noteIndex] ?? event.velocity, event.duration);
                    }
                  } else {
                    this.triggerTrackVoice(entry.track, chain, event.notes, event.duration, time, event.velocity, event.time);
                  }
                }, event.time);
              }
            }

            offlineContext.transport.start(0);
          } finally {
            this.reverbChain = liveReverbChain;
            this.trackSynths = liveTrackSynths;
          }
        }, renderDuration, 2, WAV_EXPORT_SAMPLE_RATE, signal);
      } finally {
        this.reverbChain = liveReverbChain;
        this.trackSynths = liveTrackSynths;
        for (const chain of offlineTrackChains) {
          try {
            this.disposeTrackChain(chain);
          } catch {
          }
        }
        if (offlineReverbChain) {
          try {
            disposeReverbAudioChain(offlineReverbChain);
          } catch {
          }
        }
        if (offlineContextRef) {
          try {
            disposeMasterBus(offlineContextRef);
          } catch {
          }
        }
      }

      this.setWavExportProgress(ENCODE_PROGRESS_START, 'Encoding WAV...');
      await this.$nextTick();
      signal?.throwIfAborted();

      const audioBuffer = (rendered as { get?: () => AudioBuffer }).get
        ? (rendered as { get: () => AudioBuffer }).get()
        : (rendered as unknown as AudioBuffer);

      const channels: Float32Array[] = [];
      for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
        channels.push(audioBuffer.getChannelData(channel));
      }

      let lastReportedProgress = ENCODE_PROGRESS_START;
      return encodeWavInWorker(channels, audioBuffer.sampleRate, {
        signal,
        onProgress: (ratio) => {
          const progress = ENCODE_PROGRESS_START + (ENCODE_PROGRESS_END - ENCODE_PROGRESS_START) * ratio;
          if (progress - lastReportedProgress < 1) {
            return;
          }
          lastReportedProgress = progress;
          this.setWavExportProgress(progress, 'Encoding WAV...');
        },
      });
    },
    getDraftData(): PresetData {
      return normalizePresetData({
        ...(this.studio === undefined ? {} : { studio: this.studio }),
        bpm: this.bpm,
        a4: this.a4,
        masterGain: this.masterGain,
        masterPulse: this.masterPulse,
        forte: this.forte,
        bitmaskSequenceInput: this.bitmaskSequenceInput,
        tracks: this.tracks.map((track) => clonePresetTrackData(track)),
        reverb: {
          enabled: this.reverbEnabled,
          decay: this.reverbDecay,
          decayCurve: this.reverbDecayCurve,
          preDelay: this.reverbPreDelay,
          dry: this.reverbDry,
          wet: this.reverbWet,
          lowCut: this.reverbLowCut,
          highCut: this.reverbHighCut,
        },
      });
    },
    applyDraftData(data: PresetData, options: { preserveTrackMixStates?: boolean } = {}) {
      this.invalidateDevelopmentPlayback();
      const normalized = clonePresetData(normalizePresetData(data));
      const previousTrackMixStates = this.trackMixStates;
      this.studio = normalizeStudio(normalized.studio);
      this.developmentSchedule = null;
      this.bpm = normalized.bpm;
      this.a4 = normalized.a4;
      this.masterGain = normalized.masterGain;
      this.masterPulse = normalizeMasterPulse(normalized.masterPulse);
      this.forte = normalized.forte;
      this.bitmaskSequenceInput = normalized.bitmaskSequenceInput;
      this.reverbEnabled = normalized.reverb.enabled;
      this.reverbDecay = normalized.reverb.decay;
      this.reverbDecayCurve = normalized.reverb.decayCurve;
      this.reverbPreDelay = normalized.reverb.preDelay;
      this.reverbDry = normalized.reverb.dry;
      this.reverbWet = normalized.reverb.wet;
      this.reverbLowCut = normalized.reverb.lowCut;
      this.reverbHighCut = normalized.reverb.highCut;

      const fallbackTrackId = normalized.tracks[0]?.id ?? null;
      const preferredTrackId = normalized.tracks.some((track) => track.id === this.selectedTrackId)
        ? this.selectedTrackId
        : fallbackTrackId;
      this.tracks = normalized.tracks.map((track) => clonePresetTrackData(track));
      this.trackMixStates = options.preserveTrackMixStates
        ? Object.fromEntries(
          normalized.tracks
            .filter((track) => previousTrackMixStates[track.id])
            .map((track) => [track.id, previousTrackMixStates[track.id]]),
        )
        : {};
      this.selectedTrackId = preferredTrackId;
      this.applyRealtimeSettings();
    },
    applyRealtimeSettings(options: { rebuildLoops?: boolean; createMissingChains?: boolean } = {}) {
      if (this.developmentPlayer || this.developmentController) this.stopSequencer();
      const rebuildLoops = options.rebuildLoops ?? true;
      const createMissingChains = options.createMissingChains ?? this.isRunning;
      if (Tone.getTransport().bpm.value !== this.bpm) Tone.getTransport().bpm.value = this.bpm;
      setMasterGainDb(getMasterBus(), this.masterGain);
      void setMasterPulse(getMasterBus(), this.masterPulse, this.bpm).catch(error => {
        this.showPlaybackErrorMessage(`Master Pulse could not start: ${String(error)}`);
      });
      const signatureTrack = this.currentTrack ?? this.tracks[0];
      if (signatureTrack) {
        Tone.getTransport().timeSignature = [signatureTrack.numerator, signatureTrack.denominator];
      }
      this.updateSynths(undefined, createMissingChains);

      if (this.isRunning && rebuildLoops) {
        this.scheduleTrackLoopRebuild();
      }
    },
    refreshDirtyState() {
      const manager = this.$refs.presetManager as { syncDirtyState?: () => void } | undefined;
      manager?.syncDirtyState?.();
    },
    handlePresetDirtyChange(nextDirty: boolean) {
      this.isDirty = nextDirty;
    },
    handleDraftChange() {
      this.invalidateDevelopmentPlayback();
      this.applyRealtimeSettings();
      this.refreshDirtyState();
    },
    handleMasterPulseChange(settings: MasterPulseSettings) {
      this.masterPulse = normalizeMasterPulse(settings);
      void setMasterPulse(getMasterBus(), this.masterPulse, this.bpm).catch(error => {
        this.showPlaybackErrorMessage(`Master Pulse could not start: ${String(error)}`);
      });
      this.refreshDirtyState();
    },
    handleReverbDraftChange(nextReverb: PresetReverbData) {
      this.invalidateDevelopmentPlayback();
      this.reverbEnabled = nextReverb.enabled;
      this.reverbDecay = nextReverb.decay;
      this.reverbDecayCurve = nextReverb.decayCurve;
      this.reverbPreDelay = nextReverb.preDelay;
      this.reverbDry = nextReverb.dry;
      this.reverbWet = nextReverb.wet;
      this.reverbLowCut = nextReverb.lowCut;
      this.reverbHighCut = nextReverb.highCut;
      this.updateReverbChain();
      for (const track of this.tracks) {
        const chain = this.trackSynths[track.id];
        if (chain) {
          this.updateTrackChainSettings(track, chain);
        }
      }
      this.refreshDirtyState();
    },
    async confirmDiscardChanges(actionLabel: string): Promise<boolean> {
      if (!this.isDirty) {
        return true;
      }

      return this.askForConfirmation('Unsaved Changes', `You have unsaved changes. ${actionLabel}?`, 'Continue');
    },
    currentPresetFilenamePart() {
      const manager = this.$refs.presetManager as { currentPreset?: { name?: string } | null } | undefined;
      return (manager?.currentPreset?.name ?? 'preset').replace(/[^a-z0-9-_]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'preset';
    },
    formattedDate() {
      return (timestamp => `${new Date(timestamp).getUTCFullYear()}${String(new Date(timestamp).getUTCMonth() + 1).padStart(2, '0')}${String(new Date(timestamp).getUTCDate()).padStart(2, '0')}T${String(new Date(timestamp).getUTCHours()).padStart(2, '0')}${String(new Date(timestamp).getUTCMinutes()).padStart(2, '0')}${String(new Date(timestamp).getUTCSeconds()).padStart(2, '0')}Z`)(Date.now());
    },
    async initializeMidi() {
      try {
        const access = await navigator.requestMIDIAccess();
        this.midiAccess = access;
        
        this.midiDevices = Array.from(access.outputs.values()).map(output => output.name!);
      } catch (error) {
        console.error("Failed to initialize MIDI:", error);
      }
    },
    updateMidiDevice() {
      const device = Array.from(this.midiAccess?.outputs.values() || []).find(output => output.name === this.selectedMidiDevice);
      this.midiOutput = device || null;
    },
    updateMidiMode() {
      if (this.useMidiOutput) {
        this.showLiveAudio = false;
        this.initializeMidi();
      } else {
        //this.midiOutput = null;
      }

    },
    async playNoteWithMidi(note: number, velocity: number, duration: Tone.Unit.Seconds, when: number, midiChannel: number) {
      if (this.midiOutput!!) {
          const noteOn = [0x90 + midiChannel - 1, note, Math.round(velocity * 127)];
          const noteOff = [0x80 + midiChannel - 1, note, 0];

          // 'when' is in the AudioContext time coordinates; convert to Performance timeline
          const ctxNow = Tone.now();
          const nowMs = performance.now();
          // Schedule relative to now; clamp to 0 to avoid negative scheduling
          const delayMs = Math.max(0, (when - ctxNow) * 1000);
          const onTimeMs = nowMs + delayMs;
          const offTimeMs = onTimeMs + Number(duration) * 1000;

          this.midiOutput!.send(noteOn, onTimeMs);
          this.midiOutput!.send(noteOff, offTimeMs);
      }
    },
    getOrCreateReverbChain(): ReverbAudioChain {
      if (this.reverbChain) {
        return this.reverbChain as ReverbAudioChain;
      }

      this.reverbChain = createReverbAudioChain({
        decay: this.reverbDecay,
        decayCurve: this.reverbDecayCurve,
        preDelay: this.reverbPreDelay,
        lowCutFrequency: this.midiToFrequency(this.reverbLowCut),
        highCutFrequency: this.midiToFrequency(this.reverbHighCut),
      });
      return this.reverbChain as ReverbAudioChain;
    },
    getTrackEchoMaxDelay(track: PresetTrackData): number {
      if (!track.echoEnabled) return 1;
      const delay = this.getEchoDelaySeconds(track.echoDelay);
      // Give live echoes room to slow down without reallocating their delay line.
      return Math.min(179, Math.max(1, Tone.getContext().isOffline ? delay : 2 * delay));
    },
    createTrackAudioChain(options: { echoPingPong?: boolean; maxDelay?: number; phaserStages?: number; phaserCenterFrequency?: number } = {}): TrackAudioChain {
      preparePeriodicWaveContext(Tone.getContext());
      const echoPingPong = options.echoPingPong ?? true;
      const maxDelay = options.maxDelay ?? 1;
      const phaserStages = options.phaserStages ?? DEFAULT_PRESET_TRACK_DATA.phaserStages;
      const phaserCenterFrequency = options.phaserCenterFrequency ?? this.midiToFrequency(DEFAULT_PRESET_TRACK_DATA.phaserCenter);
      const sourceBus = markRaw(new Tone.Gain(1));
      const limiterGain = markRaw(new Tone.Gain(1));
      const limiter = markRaw(new Tone.WaveShaper(TANH_CURVE));
      const outputGain = markRaw(new Tone.Gain(1));
      const fadeGain = markRaw(new Tone.Gain(1));
      const mixGain = markRaw(new Tone.Gain(1));
      const echoReturnGain = markRaw(new Tone.Gain(1));
      const dryGain = markRaw(new Tone.Gain(1));
      dryGain.connect(getMasterBus(dryGain.context).input);
      const reverbSend = markRaw(new Tone.Gain(0));
      const drumReverbFadeGain = markRaw(new Tone.Gain(1));
      const drumReverbTrackGain = markRaw(new Tone.Gain(1));

      // Only the always-on backbone is wired here; sources and effects join the chain
      // when routeTrackAudioChain runs for the track's current settings.
      const duckGain = markRaw(new Tone.Gain(1));
      mixGain.connect(duckGain);
      duckGain.connect(dryGain);
      reverbSend.connect(this.getOrCreateReverbChain().lowCut);
      drumReverbFadeGain.connect(drumReverbTrackGain);
      drumReverbTrackGain.connect(reverbSend);

      // markRaw keeps Vue from deep-proxying the chain: the scheduler touches it on every
      // note, and standardized-audio-context also rejects proxied nodes on connect().
      return markRaw({
        synth: null,
        synthGain: null,
        noiseSynth: null,
        breathFilter: null,
        breathGain: null,
        filter: null,
        filterLfo: null,
        choir: null,
        sourceBus,
        waveshaper: null,
        limiterGain,
        limiter,
        tremolo: null,
        vibrato: null,
        chorus: null,
        flanger: null,
        flangerLfo: null,
        phaser: null,
        phaserStages,
        phaserCenterFrequency,
        echo: null,
        echoPingPong,
        maxDelay,
        echoReturnGain,
        duckGain,
        dryGain,
        reverbSend,
        drumReverbFadeGain,
        drumReverbTrackGain,
        outputGain,
        fadeGain,
        mixGain,
        drumInstruments: {},
        drumSignature: '',
        drumParameterSignature: '',
        drumChokeMap: new Map<DrumVoiceId, DrumVoiceId[]>(),
        drumRebuildTimer: null,
        routingSignature: '',
        voiceSignature: '',
        wavetableLfoLoop: null,
        lastAppliedPartials: null,
        preparedWavetable: null,
        modulationTrack: null,
        modulationNoteStartSeconds: 0,
        soundingNotes: [],
      });
    },
    getTrackSynthVoiceCount(track: PresetTrackData, context: Tone.BaseContext): number {
      const developed = this.developmentSchedule?.tracks.find(entry => entry.track.id === track.id);
      if (developed && !context.isOffline) return getScheduledVoiceCount(developed.events, track.polyphony,
        track.release, context.lookAhead);
      const notesPerEvent = this.computeActualNotes(track).reduce((count, notes) => Math.max(count, notes.length), 1);
      return getSynthVoiceCount(
        track.polyphony,
        Math.max(track.release, ...(this.developmentSchedule?.tracks.find(entry => entry.track.id === track.id)?.events
          .map(event => Number(event.locks?.release ?? event.settings?.release ?? track.release)) ?? [])),
        this.getTrackQuant(track),
        context.lookAhead,
        notesPerEvent,
        context.isOffline ? MAX_POOLED_VOICES : MAX_REALTIME_POOLED_VOICES,
      );
    },
    ensureTrackSynth(chain: TrackAudioChain, track: PresetTrackData): TrackSynth {
      if (!chain.synth) {
        if (isMonophonic(track.polyphony)) {
          chain.synth = markRaw(new MonoGlideSynth());
        } else {
          const synth = markRaw(new Tone.PolySynth(PitchEnvelopeSynth));
          configureRealtimeScheduling(synth.context);
          const voiceCount = this.getTrackSynthVoiceCount(track, synth.context);
          // Released voices still occupy Tone's pool until their envelope ends. Allow
          // temporary tail capacity; claimVoices enforces the track's musical limit.
          synth.maxPolyphony = MAX_POOLED_VOICES;
          // Reuse voices instead of letting Tone dispose and rebuild them every second.
          retainVoicePool(synth as unknown as Tone.PolySynth, voiceCount);
          prewarmVoicePool(synth as unknown as Tone.PolySynth, voiceCount);
          chain.synth = synth;
        }
        chain.soundingNotes.length = 0;
        chain.synthGain = chain.synthGain ?? markRaw(new Tone.Gain(1));
        chain.routingSignature = '';
      }
      return chain.synth;
    },
    /**
     * Mono and poly are separate Tone instruments, so crossing one voice tears the old
     * engine down and lets `ensureTrackSynth` build the other one.
     */
    syncTrackSynthEngine(track: PresetTrackData, chain: TrackAudioChain) {
      if (!chain.synth) {
        return;
      }

      const isMono = chain.synth instanceof MonoGlideSynth;
      if (isMono === isMonophonic(track.polyphony)) {
        if (!isMono) {
          const synth = chain.synth as Tone.PolySynth;
          configureRealtimeScheduling(synth.context);
          const voiceCount = this.getTrackSynthVoiceCount(track, synth.context);
          synth.maxPolyphony = MAX_POOLED_VOICES;
          retainVoicePool(synth as unknown as Tone.PolySynth, voiceCount);
          prewarmVoicePool(synth as unknown as Tone.PolySynth, voiceCount);
        }
        return;
      }

      chain.synth.disconnect();
      chain.synth.dispose();
      chain.synth = null;
      chain.lastAppliedPartials = null;
      chain.soundingNotes.length = 0;
      chain.voiceSignature = '';
      chain.routingSignature = '';
    },
    ensureTrackNoiseSynth(chain: TrackAudioChain): Tone.NoiseSynth {
      if (!chain.noiseSynth) {
        chain.noiseSynth = markRaw(new Tone.NoiseSynth({
          noise: { type: 'pink' },
          envelope: {
            attack: ENVELOPE_SMOOTHING_SECONDS,
            decay: ENVELOPE_SMOOTHING_SECONDS,
            sustain: 1,
            release: ENVELOPE_SMOOTHING_SECONDS,
          },
        }));
        chain.routingSignature = '';
      }
      return chain.noiseSynth;
    },
    ensureTrackBreathFilter(chain: TrackAudioChain): Tone.Filter {
      if (!chain.breathFilter) {
        chain.breathFilter = markRaw(new Tone.Filter({
          type: 'bandpass',
          frequency: 1000,
          Q: BREATH_FILTER_Q,
          rolloff: -12,
        }));
        chain.routingSignature = '';
      }
      return chain.breathFilter;
    },
    ensureTrackBreathGain(chain: TrackAudioChain): Tone.Gain {
      if (!chain.breathGain) {
        chain.breathGain = markRaw(new Tone.Gain(0));
        chain.routingSignature = '';
      }
      return chain.breathGain;
    },
    ensureTrackFilter(chain: TrackAudioChain): Tone.Filter {
      if (!chain.filter) {
        chain.filter = markRaw(new Tone.Filter());
        chain.filterLfo = markRaw(new FilterLfo(chain.filter));
        chain.routingSignature = '';
      }
      return chain.filter;
    },
    ensureTrackChoirBank(chain: TrackAudioChain): ChoirFormantBank {
      if (!chain.choir) {
        const input = markRaw(new Tone.Gain(1));
        const output = markRaw(new Tone.Gain(1));
        const formants = Array.from({ length: CHOIR_FORMANT_FILTER_COUNT }, () => {
          const formantFilter = markRaw(new Tone.Filter({
            type: 'bandpass',
            frequency: 1000,
            Q: 8,
            rolloff: -12,
          }));
          const formantGain = markRaw(new Tone.Gain(0));
          input.connect(formantFilter);
          formantFilter.connect(formantGain);
          formantGain.connect(output);
          return { filter: formantFilter, gain: formantGain } satisfies ChoirFormantPath;
        });
        chain.choir = markRaw({ input, output, formants });
        chain.routingSignature = '';
      }
      return chain.choir;
    },
    ensureTrackVibrato(chain: TrackAudioChain, track: PresetTrackData): Tone.Vibrato {
      if (!chain.vibrato) {
        chain.vibrato = markRaw(new Tone.Vibrato({
          frequency: track.vibratoFrequency,
          depth: this.clampNormalRange(track.vibratoDepth),
          wet: 1,
        }));
        chain.routingSignature = '';
      }
      return chain.vibrato;
    },
    ensureTrackTremolo(chain: TrackAudioChain, track: PresetTrackData): Tone.Tremolo {
      if (!chain.tremolo) {
        chain.tremolo = markRaw(new Tone.Tremolo({
          frequency: track.tremoloFrequency,
          depth: this.clampNormalRange(track.tremoloDepth),
          spread: track.tremoloSpread,
          wet: 1,
        }));
        chain.tremolo.start();
        chain.routingSignature = '';
      }
      return chain.tremolo;
    },
    ensureTrackChorus(chain: TrackAudioChain): Tone.Chorus {
      if (!chain.chorus) {
        chain.chorus = markRaw(new Tone.Chorus());
        chain.chorus.start();
        chain.routingSignature = '';
      }
      return chain.chorus;
    },
    ensureTrackFlanger(chain: TrackAudioChain): Tone.FeedbackDelay {
      if (!chain.flanger) {
        const flanger = markRaw(new Tone.FeedbackDelay({
          maxDelay: FLANGER_MAX_DELAY_SECONDS,
          delayTime: DEFAULT_PRESET_TRACK_DATA.flangerDelay / 1000,
          feedback: 0,
        }));
        const flangerLfo = markRaw(new Tone.LFO());
        // The LFO drives the delay line directly, so its output range is the absolute sweep in seconds.
        flangerLfo.connect(flanger.delayTime);
        flangerLfo.start();
        chain.flanger = flanger;
        chain.flangerLfo = flangerLfo;
        chain.routingSignature = '';
      }
      return chain.flanger;
    },
    ensureTrackPhaser(chain: TrackAudioChain): Phaser {
      if (!chain.phaser) {
        chain.phaser = markRaw(new Phaser({
          stages: chain.phaserStages,
          centerFrequency: chain.phaserCenterFrequency,
        }));
        chain.routingSignature = '';
      }
      return chain.phaser;
    },
    ensureTrackEcho(chain: TrackAudioChain): Tone.FeedbackDelay | Tone.PingPongDelay {
      if (!chain.echo) {
        chain.echo = markRaw(chain.echoPingPong
          ? new Tone.PingPongDelay({ maxDelay: chain.maxDelay })
          : new Tone.FeedbackDelay({ maxDelay: chain.maxDelay }));
        chain.routingSignature = '';
      }
      return chain.echo;
    },

    scheduleDrumInstrumentRebuild(track: PresetTrackData, chain: TrackAudioChain) {
      if (chain.drumRebuildTimer !== null) {
        window.clearTimeout(chain.drumRebuildTimer);
      }

      chain.drumRebuildTimer = window.setTimeout(() => {
        chain.drumRebuildTimer = null;
        const currentTrack = this.tracks.find((entry) => entry.id === track.id) ?? track;
        this.rebuildDrumInstruments(currentTrack, chain, true);
      }, 120);
    },
    routeDrumInstrument(track: PresetTrackData, chain: TrackAudioChain, instrument: DrumInstrument) {
      instrument.node.disconnect();
      instrument.echoSend.disconnect();
      instrument.reverbSend.disconnect();
      instrument.node.connect(chain.sourceBus);
      instrument.node.connect(instrument.echoSend);
      instrument.node.connect(instrument.reverbSend);
      if (track.echoEnabled) {
        instrument.echoSend.connect(this.ensureTrackEcho(chain));
      }
      instrument.reverbSend.connect(chain.drumReverbFadeGain);
    },
    rebuildDrumInstruments(track: PresetTrackData, chain: TrackAudioChain, force = false) {
      if (track.trackKind !== 'rhythmic') {
        if (chain.drumRebuildTimer !== null) {
          window.clearTimeout(chain.drumRebuildTimer);
          chain.drumRebuildTimer = null;
        }
        Object.values(chain.drumInstruments).forEach((instrument) => instrument.dispose());
        chain.drumInstruments = {};
        chain.drumChokeMap = new Map();
        chain.drumSignature = '';
        chain.drumParameterSignature = '';
        return;
      }

      const signature = JSON.stringify({
        lanes: track.drumLanes.map((lane) => lane.voiceId),
        velocityBits: track.drumVelocityBits,
      });
      const parameterSignature = JSON.stringify(track.drumLanes);
      if (!force && signature === chain.drumSignature) {
        if (parameterSignature !== chain.drumParameterSignature) {
          chain.drumChokeMap = buildDrumChokeMap(track.drumLanes);
        }
        let requiresRebuild = false;
        for (const lane of track.drumLanes) {
          const updated = chain.drumInstruments[lane.voiceId]?.update?.(lane.parameters);
          if (updated !== true) {
            requiresRebuild = true;
          }
        }
        if (requiresRebuild && parameterSignature !== chain.drumParameterSignature) {
          this.scheduleDrumInstrumentRebuild(track, chain);
        }
        chain.drumParameterSignature = parameterSignature;
        return;
      }

      if (chain.drumRebuildTimer !== null) {
        window.clearTimeout(chain.drumRebuildTimer);
        chain.drumRebuildTimer = null;
      }
      Object.values(chain.drumInstruments).forEach((instrument) => instrument.dispose());
      chain.drumInstruments = {};
      for (const lane of track.drumLanes) {
        // markRaw is required: Vue would otherwise deep-proxy the Tone/Web Audio nodes,
        // and standardized-audio-context rejects proxied nodes with InvalidStateError on connect().
        chain.drumInstruments[lane.voiceId] = markRaw(createDrumInstrument(lane.voiceId, lane.parameters));
      }
      chain.drumChokeMap = buildDrumChokeMap(track.drumLanes);
      if (chain.routingSignature) {
        Object.values(chain.drumInstruments).forEach((instrument) => this.routeDrumInstrument(track, chain, instrument));
      }
      chain.drumSignature = signature;
      chain.drumParameterSignature = parameterSignature;
    },
    getTrackRoutingSignature(track: PresetTrackData): string {
      return [
        track.trackKind,
        resolveSynthMode(track),
        this.getEffectiveTrackWaveform(track),
        track.breathEnabled,
        track.vibratoEnabled,
        track.tremoloEnabled,
        track.chorusEnabled,
        track.flangerEnabled,
        track.phaserEnabled,
        track.echoEnabled,
        track.filterEnabled,
      ].join('|');
    },
    getOrCreateTrackChain(track: PresetTrackData): TrackAudioChain {
      const existing = this.trackSynths[track.id];
      if (existing) {
        return existing;
      }

      const buildStarted = performance.now();
      const chain = this.createTrackAudioChain({
        echoPingPong: track.echoPingPong,
        maxDelay: this.getTrackEchoMaxDelay(track),
        phaserStages: track.phaserStages,
        phaserCenterFrequency: this.midiToFrequency(track.phaserCenter),
      });
      this.trackSynths[track.id] = chain;
      this.updateTrackChainSettings(track, chain);
      recordLiveGraphBuild(chain.sourceBus.context, track.id, buildStarted);
      return chain;
    },
    /**
     * Echo and phaser bake a few options into their constructor, so only those nodes are
     * rebuilt when the options change instead of tearing down the whole track chain.
     */
    syncTrackChainNodeOptions(track: PresetTrackData, chain: TrackAudioChain) {
      const maxDelay = this.getTrackEchoMaxDelay(track);
      if (chain.echoPingPong !== track.echoPingPong || (track.echoEnabled && this.getEchoDelaySeconds(track.echoDelay) > chain.maxDelay)) {
        chain.echoPingPong = track.echoPingPong;
        chain.maxDelay = maxDelay;
        if (chain.echo) {
          chain.echo.disconnect();
          chain.echo.dispose();
          chain.echo = null;
          chain.routingSignature = '';
        }
      }

      const phaserCenterFrequency = this.midiToFrequency(track.phaserCenter);
      if (chain.phaserStages !== track.phaserStages || chain.phaserCenterFrequency !== phaserCenterFrequency) {
        chain.phaserStages = track.phaserStages;
        chain.phaserCenterFrequency = phaserCenterFrequency;
        if (chain.phaser) {
          chain.phaser.disconnect();
          chain.phaser.dispose();
          chain.phaser = null;
          chain.routingSignature = '';
        }
      }
    },
    getEffectiveTrackWaveform(track: PresetTrackData): string {
      if (track.tonewheelWavetable.enabled
        && track.tonewheelWavetable.configurations.some((configuration) => configuration.source)) {
        return 'sine';
      }
      return resolveSynthMode(track) === 'additive' ? getEffectiveWaveform(track.partialGenerator, track.waveform) : 'sine';
    },
    isChoirWaveform(waveform: string): waveform is ChoirWaveform {
      return waveform === 'choir-ah' || waveform === 'choir-oh';
    },
    getChoirFormantBands(waveform: string): readonly FormantBand[] {
      return this.isChoirWaveform(waveform) ? CHOIR_FORMANT_BANDS[waveform] : [];
    },
    updateChoirFormantBank(waveform: string, choirFormants: ChoirFormantPath[]) {
      const bands = this.getChoirFormantBands(waveform);

      choirFormants.forEach((path, index) => {
        const band = bands[index];
        if (!band) {
          path.gain.gain.value = 0;
          return;
        }

        const safeBandwidth = Math.max(20, band.bandwidth);
        setFilterSettings(path.filter, {
          type: 'bandpass',
          frequency: band.frequency,
          Q: Math.max(0.5, band.frequency / safeBandwidth),
          rolloff: -12,
        });
        path.gain.gain.value = getChoirFormantBandGainLinear(band.gainDb);
      });
    },
    getOscillatorType(track: PresetTrackData): string {
      return resolveSynthMode(track) === 'additive' && track.unisonVoices > 1 ? 'fatcustom' : 'custom';
    },
    getPartialOscillatorVolume(track: PresetTrackData, partials: number[]): number {
      const hasGenericWavetable = track.tonewheelWavetable.enabled
        && track.tonewheelWavetable.configurations.some((configuration) => configuration.source);
      return normalizePartialGenerator(track.partialGenerator).type === 'tonewheel' && !hasGenericWavetable
        ? 0 : Tone.gainToDb(hasGenericWavetable
          ? getRealtimePartialSpectrumGain(partials)
          : getPartialSpectrumGain(partials));
    },
    getTonewheelPartials(track: PresetTrackData, timeSeconds = 0, noteStartSeconds = 0,
      preparedWavetable?: ReturnType<typeof preparePartialWavetable> | null): number[] {
      const generator = normalizePartialGenerator(track.partialGenerator);
      const hasGenericWavetable = track.tonewheelWavetable.enabled
        && track.tonewheelWavetable.configurations.some((configuration) => configuration.source);
      const wavetableActive = track.tonewheelWavetable.enabled
        && (generator.type === 'tonewheel' || hasGenericWavetable);
      const animated = wavetableActive
        && track.tonewheelWavetable.lfos.some((lfo) => (
          lfo.enabled && lfo.depth !== 0 && lfo.routes.some((route) => route !== 0)
        ));
      const fallbackSource = {
        partialGenerator: generator,
        waveform: track.waveform,
        tonewheelDrawbars: track.tonewheelDrawbars,
      };
      const drawbars = generator.type === 'tonewheel' && !hasGenericWavetable ? interpolateModulatedTonewheelDrawbars(
        track.tonewheelWavetable,
        track.tonewheelDrawbars,
        {
          timeSeconds,
          noteStartSeconds,
          bpm: this.bpm,
        },
      ) : undefined;
      const key = animated ? '' : [
        this.getEffectiveTrackWaveform(track),
        JSON.stringify(generator),
        drawbars?.join(',') ?? '',
        hasGenericWavetable ? JSON.stringify(track.tonewheelWavetable) : '',
      ].join('|');
      const cached = animated ? undefined : partialSpectrumCache.get(key);
      if (cached) {
        return cached;
      }

      const timing = { timeSeconds, noteStartSeconds, bpm: this.bpm };
      const partials = hasGenericWavetable
        ? preparedWavetable
          ? preparedWavetable(getModulatedPartialWavetablePosition(track.tonewheelWavetable, timing))
          : blendModulatedPartialWavetableSpectra(track.tonewheelWavetable, fallbackSource, timing)
        : generatePartialSpectrum(generator, track.waveform, drawbars);
      // Trailing silent partials only make the periodic wave more expensive to build.
      let length = partials.length;
      while (length > 1 && partials[length - 1] === 0) {
        length -= 1;
      }
      const trimmed = length === partials.length ? partials : partials.slice(0, length);
      if (!animated) {
        if (partialSpectrumCache.size >= PARTIAL_SPECTRUM_CACHE_LIMIT) {
          partialSpectrumCache.clear();
        }
        partialSpectrumCache.set(key, trimmed);
      }
      return trimmed;
    },
    triggerTrackVoice(
      track: PresetTrackData,
      chain: TrackAudioChain,
      notes: number[],
      duration: Tone.Unit.Time,
      when: Tone.Unit.Time,
      velocity: number,
      modulationTimeSeconds?: number,
      eventEnvelope?: { attack: number; decay: number; sustain: number; release: number },
    ) {
      const frequencies = this.getTrackPlaybackFrequencies(track, notes);
      const synth = this.ensureTrackSynth(chain, track);
      const modulationTime = modulationTimeSeconds ?? Tone.getTransport().getSecondsAtTime(when);
      if (track.filterEnabled && track.filterLfoEnabled && track.filterLfoRetrigger === 'note') {
        synth.set({ filterLfoNoteStartSeconds: synth.toSeconds(when) } as Parameters<PitchEnvelopeSynth['set']>[0]);
      }
      chain.modulationNoteStartSeconds = modulationTime;
      this.applyTonewheelModulation(track, chain, modulationTime);
      if (['additive', 'partial-bank'].includes(resolveSynthMode(track)) && track.breathEnabled && frequencies.length > 0) {
        const averageFrequency = frequencies.reduce((sum, frequency) => sum + frequency, 0) / frequencies.length;
        const maximumFrequency = chain.sourceBus.context.sampleRate * 0.45;
        this.ensureTrackBreathFilter(chain).frequency.setValueAtTime(
          Math.min(maximumFrequency, averageFrequency * track.breathHarmonic),
          synth.toSeconds(when),
        );
        this.ensureTrackNoiseSynth(chain).triggerAttackRelease(duration, when, velocity);
      }
      if (synth instanceof MonoGlideSynth) {
        synth.triggerNotes(frequencies, duration, when, velocity);
        return;
      }

      const voiced = limitPolyphony(frequencies, track.polyphony);
      const startTime = synth.toSeconds(when);
      const stolen = claimVoices(
        chain.soundingNotes,
        voiced,
        startTime,
        startTime + synth.toSeconds(duration),
        track.polyphony,
      );
      if (stolen.length > 0) {
        synth.triggerRelease(stolen, startTime);
      }
      triggerPooledNote(synth, voiced, synth.toSeconds(duration), startTime, velocity,
        eventEnvelope ? voice => voice.set({ envelope: eventEnvelope }) : undefined);
    },
    getTrackPlaybackFrequencies(track: PresetTrackData, notes: number[]): number[] {
      return notes.map((note) => this.midiToFrequency(note - 12));
    },
    getTrackFilterMidi(track: PresetTrackData, notes: number[] = []): number {
      if (!track.filterEnabled || notes.length === 0 || track.filterKeyFollow === 0) {
        return track.filterFrequency;
      }

      const averageMidi = notes.reduce((sum, note) => sum + note, 0) / notes.length;
      return Math.max(0, Math.min(127, track.filterFrequency + (averageMidi - 69) * track.filterKeyFollow / 100));
    },
    getTrackFilterFrequency(track: PresetTrackData, notes: number[] = []): number {
      return this.midiToFrequency(this.getTrackFilterMidi(track, notes));
    },
    scheduleFilterEnvelope(
      track: PresetTrackData,
      notes: number[],
      when: Tone.Unit.Seconds,
      noteDuration: number,
      chain: TrackAudioChain,
    ) {
      // A disabled filter is not part of the signal path, so there is nothing to automate.
      if (!track.filterEnabled) {
        return;
      }

      if (track.trackKind !== 'rhythmic') {
        return;
      }

      const filter = this.ensureTrackFilter(chain);
      const startTime = typeof when === 'number' ? when : Tone.Time(when).toSeconds();
      chain.filterLfo?.triggerNote(startTime);
      const baseMidi = this.getTrackFilterMidi(track, notes);
      const baseFrequency = this.midiToFrequency(baseMidi);
      filter.frequency.cancelAndHoldAtTime(startTime);

      if (track.filterEnvelopeAmount === 0) {
        filter.frequency.linearRampToValueAtTime(baseFrequency, startTime + ENVELOPE_SMOOTHING_SECONDS);
        chain.filterLfo?.refresh(startTime);
        return;
      }

      const gateDuration = Math.max(0, noteDuration);
      const attack = Math.max(track.filterEnvelopeAttack, ENVELOPE_SMOOTHING_SECONDS);
      const decay = Math.max(track.filterEnvelopeDecay, ENVELOPE_SMOOTHING_SECONDS);
      const release = Math.max(track.filterEnvelopeRelease, ENVELOPE_SMOOTHING_SECONDS);
      const gateTime = startTime + gateDuration;
      const attackEnd = startTime + attack;
      const decayEnd = attackEnd + decay;
      const cutoffForLevel = (level: number): number => this.midiToFrequency(
        Math.max(0, Math.min(127, baseMidi + track.filterEnvelopeAmount * level)),
      );
      const peakFrequency = cutoffForLevel(1);
      const sustainFrequency = cutoffForLevel(track.filterEnvelopeSustain);

      filter.frequency.linearRampToValueAtTime(peakFrequency, attackEnd);
      filter.frequency.linearRampToValueAtTime(sustainFrequency, decayEnd);
      filter.frequency.cancelAndHoldAtTime(gateTime);
      filter.frequency.linearRampToValueAtTime(baseFrequency, gateTime + release);
      chain.filterLfo?.refresh(startTime);
    },
    getEchoDelaySeconds(delay: EchoDelayValue): number {
      return getLfoSyncRateSeconds(delay, this.bpm);
    },
    getModulationRateSeconds(rate: ModulationRateValue): number {
      return getLfoSyncRateSeconds(rate, this.bpm);
    },
    /** Tempo-synced LFO rate: one full modulation cycle per selected note division. */
    getModulationRateHz(rate: ModulationRateValue): number {
      return 1 / Math.max(0.001, this.getModulationRateSeconds(rate));
    },
    disposeTrackChain(chain: TrackAudioChain) {
      if (chain.drumRebuildTimer !== null) {
        window.clearTimeout(chain.drumRebuildTimer);
        chain.drumRebuildTimer = null;
      }
      Object.values(chain.drumInstruments).forEach((instrument) => instrument.dispose());
      chain.drumInstruments = {};
      chain.drumChokeMap = new Map();
      chain.synth?.dispose();
      chain.synthGain?.dispose();
      chain.noiseSynth?.dispose();
      chain.breathFilter?.dispose();
      chain.breathGain?.dispose();
      chain.filterLfo?.dispose();
      chain.filter?.dispose();
      if (chain.choir) {
        chain.choir.formants.forEach((path) => {
          path.filter.dispose();
          path.gain.dispose();
        });
        chain.choir.input.dispose();
        chain.choir.output.dispose();
      }
      chain.sourceBus.dispose();
      if (chain.waveshaper) disposeWaveshaperAudioChain(chain.waveshaper);
      chain.limiterGain.dispose();
      chain.limiter.dispose();
      chain.tremolo?.dispose();
      chain.vibrato?.dispose();
      chain.flangerLfo?.dispose();
      chain.chorus?.dispose();
      chain.flanger?.dispose();
      chain.phaser?.dispose();
      chain.wavetableLfoLoop?.dispose();
      chain.echo?.dispose();
      chain.echoReturnGain.dispose();
      disposeDetector(chain);
      chain.duckGain.dispose();
      chain.dryGain.dispose();
      chain.reverbSend.dispose();
      chain.drumReverbFadeGain.dispose();
      chain.drumReverbTrackGain.dispose();
      chain.outputGain.dispose();
      chain.fadeGain.dispose();
      chain.mixGain.dispose();
    },
    updateReverbChain() {
      const chain = this.getOrCreateReverbChain();
      updateReverbAudioChain(chain, {
        decay: this.reverbDecay,
        decayCurve: this.reverbDecayCurve,
        preDelay: this.reverbPreDelay,
        lowCutFrequency: this.midiToFrequency(this.reverbLowCut),
        highCutFrequency: this.midiToFrequency(this.reverbHighCut),
      });
      // A convolver keeps burning CPU on silence, so the tail is unplugged from the
      // destination whenever the reverb bus is switched off.
      setReverbOutputEnabled(chain, this.reverbEnabled);
    },
    routeTrackAudioChain(track: PresetTrackData, chain: TrackAudioChain) {
      const isChoir = this.isChoirWaveform(this.getEffectiveTrackWaveform(track));

      chain.synth?.disconnect();
      chain.synthGain?.disconnect();
      chain.noiseSynth?.disconnect();
      chain.breathFilter?.disconnect();
      chain.breathGain?.disconnect();
      if (chain.choir) {
        chain.choir.input.disconnect();
        chain.choir.output.disconnect();
        chain.choir.formants.forEach((path) => {
          path.filter.disconnect();
          path.gain.disconnect();
        });
        // Rebuild the parallel choir bank graph so choir mode can fan out cleanly.
        chain.choir.formants.forEach((path) => {
          chain.choir!.input.connect(path.filter);
          path.filter.connect(path.gain);
          path.gain.connect(chain.choir!.output);
        });
      }
      chain.sourceBus.disconnect();
      chain.waveshaper?.output.disconnect();
      chain.limiterGain.disconnect();
      (chain.limiter as Tone.ToneAudioNode).disconnect();
      chain.outputGain.disconnect();
      chain.vibrato?.disconnect();
      chain.tremolo?.disconnect();
      chain.chorus?.disconnect();
      chain.flanger?.disconnect();
      chain.phaser?.disconnect();
      chain.echo?.disconnect();
      chain.echoReturnGain.disconnect();
      chain.filter?.disconnect();
      chain.mixGain.disconnect();

      if (track.trackKind === 'rhythmic') {
        Object.values(chain.drumInstruments).forEach((instrument) => {
          this.routeDrumInstrument(track, chain, instrument);
        });
      } else {
        const synth = this.ensureTrackSynth(chain, track);
        const synthGain = chain.synthGain!;
        const oscillatorTarget = isChoir ? this.ensureTrackChoirBank(chain).input : chain.sourceBus;
        synth.connect(synthGain);
        synthGain.connect(oscillatorTarget);
        if (isChoir) {
          chain.choir!.output.connect(chain.sourceBus);
        }
        if (['additive', 'partial-bank'].includes(resolveSynthMode(track)) && track.breathEnabled) {
          this.ensureTrackNoiseSynth(chain).connect(this.ensureTrackBreathFilter(chain));
          chain.breathFilter!.connect(this.ensureTrackBreathGain(chain));
          chain.breathGain!.connect(chain.sourceBus);
        }
      }

      const signalChain: Tone.ToneAudioNode[] = [chain.limiterGain, chain.limiter, chain.outputGain];
      if (chain.waveshaper) {
        chain.sourceBus.connect(chain.waveshaper.input);
        chain.waveshaper.output.connect(chain.limiterGain);
      } else {
        chain.sourceBus.connect(chain.limiterGain);
      }
      if (track.vibratoEnabled) {
        signalChain.push(this.ensureTrackVibrato(chain, track));
      }
      if (track.tremoloEnabled) {
        signalChain.push(this.ensureTrackTremolo(chain, track));
      }
      if (track.chorusEnabled) {
        signalChain.push(this.ensureTrackChorus(chain));
      }
      if (track.flangerEnabled) {
        signalChain.push(this.ensureTrackFlanger(chain));
      }
      if (track.phaserEnabled) {
        signalChain.push(this.ensureTrackPhaser(chain));
      }
      if (track.echoEnabled && track.trackKind !== 'rhythmic') {
        signalChain.push(this.ensureTrackEcho(chain));
      }
      if (track.filterEnabled && track.trackKind === 'rhythmic') {
        signalChain.push(this.ensureTrackFilter(chain));
      }
      signalChain.push(chain.fadeGain, chain.mixGain);
      Tone.connectSeries(...signalChain);
      chain.mixGain.connect(chain.duckGain);
      if (track.trackKind === 'rhythmic') {
        if (track.echoEnabled) {
          this.ensureTrackEcho(chain).connect(chain.echoReturnGain);
          chain.echoReturnGain.connect(chain.sourceBus);
        }
      } else {
        chain.mixGain.connect(chain.reverbSend);
      }
    },
    updateTrackChainSettings(track: PresetTrackData, chain: TrackAudioChain) {
      chain.modulationTrack = track;
      this.disposeDisabledTrackEffects(track, chain);
      if (!chain.waveshaper && track.waveshaper.enabled) {
        chain.waveshaper = markRaw(createWaveshaperAudioChain(track.waveshaper));
        chain.routingSignature = '';
      } else if (chain.waveshaper) {
        updateWaveshaperAudioChain(chain.waveshaper, track.waveshaper);
      }
      this.rebuildDrumInstruments(track, chain);
      this.syncTrackChainNodeOptions(track, chain);
      const routingSignature = this.getTrackRoutingSignature(track);
      const envelope = {
        attackCurve: 'exponential' as const,
        attack: Math.max(track.attack, ENVELOPE_SMOOTHING_SECONDS),
        decay: Math.max(track.decay, ENVELOPE_SMOOTHING_SECONDS),
        decayCurve: 'exponential' as const,
        releaseCurve: 'exponential' as const,
        release: Math.max(track.release, ENVELOPE_SMOOTHING_SECONDS),
        sustain: track.sustain,
      };

      if (track.trackKind !== 'rhythmic') {
        this.syncTrackSynthEngine(track, chain);
        // Applying voice settings walks every pooled voice, so it is skipped whenever
        // nothing that feeds those settings actually changed.
        const voiceSignature = this.getTrackVoiceSignature(track);
        if (voiceSignature !== chain.voiceSignature) {
          chain.voiceSignature = voiceSignature;
          chain.preparedWavetable = track.tonewheelWavetable.enabled
            && track.tonewheelWavetable.configurations.some(configuration => configuration.source)
            ? preparePartialWavetable(track.tonewheelWavetable, {
              partialGenerator: normalizePartialGenerator(track.partialGenerator), waveform: track.waveform,
              tonewheelDrawbars: track.tonewheelDrawbars,
            }) : null;
          if (['additive', 'partial-bank'].includes(resolveSynthMode(track)) && track.breathEnabled) {
            this.ensureTrackNoiseSynth(chain).set({
              envelope,
              noise: { type: 'pink' },
            });
          }
          const partials = resolveSynthMode(track) === 'partial-bank' ? [1] : this.getTonewheelPartials(track, 0, 0, chain.preparedWavetable);
          const oscillatorOptions = {
            type: this.getOscillatorType(track) as Tone.ToneOscillatorType,
            count: track.unisonVoices,
            spread: track.unisonDetune,
            partials,
            volume: this.getPartialOscillatorVolume(track, partials),
          } as unknown as Tone.PolySynthOptions<Tone.Synth<Tone.SynthOptions>>['options']['oscillator'];
          const voiceOptions = {
            engine: resolveGeneratorEngine(track, this.studio?.assets ?? [], false),
            spectralSource: {
              partialGenerator: normalizePartialGenerator(track.partialGenerator), waveform: track.waveform,
              tonewheelDrawbars: track.tonewheelDrawbars, tonewheelWavetable: track.tonewheelWavetable,
              unisonVoices: track.unisonVoices, unisonDetune: track.unisonDetune,
            },
            envelope,
            oscillator: oscillatorOptions,
            pitchEnvelope: {
              attack: Math.max(track.pitchEnvelopeAttack, ENVELOPE_SMOOTHING_SECONDS),
              decay: Math.max(track.pitchEnvelopeDecay, ENVELOPE_SMOOTHING_SECONDS),
              sustain: track.pitchEnvelopeSustain,
              release: Math.max(track.pitchEnvelopeRelease, ENVELOPE_SMOOTHING_SECONDS),
            },
            pitchEnvelopeAmount: track.pitchEnvelopeAmount,
            pitchEnvelopeShape: track.pitchEnvelopeShape,
            voiceFilter: {
                enabled: track.filterEnabled,
                type: track.filterType as BiquadFilterType,
                frequencyMidi: track.filterFrequency,
                rolloff: track.filterRolloff as -12 | -24 | -48 | -96,
                Q: track.filterQ,
                gain: track.filterGain,
                keyFollow: track.filterKeyFollow,
                attack: track.filterEnvelopeAttack,
                decay: track.filterEnvelopeDecay,
                sustain: track.filterEnvelopeSustain,
                release: track.filterEnvelopeRelease,
                amount: track.filterEnvelopeAmount,
                lfoEnabled: track.filterLfoEnabled,
                lfoFrequencyHz: getLfoFrequencyHz({
                  sync: track.filterLfoSync,
                  rateHz: track.filterLfoRateHz,
                  syncRate: track.filterLfoRate,
                  bpm: this.bpm,
                }),
                lfoCycleBeats: !chain.sourceBus.context.isOffline && track.filterLfoSync
                  ? getLfoSyncRateSeconds(track.filterLfoRate, 60) : undefined,
                lfoAmount: track.filterLfoAmount,
                lfoWaveform: track.filterLfoWaveform as LfoWaveform,
                lfoInitPhase: track.filterLfoInitPhase,
                lfoRetrigger: track.filterLfoRetrigger,
                development: this.developmentSchedule && !this.useMidiOutput && track.development?.enabled
                  && track.development.automation.some(curve => curve.target === 'filterFrequency')
                  ? { controls: { ...track.development,
                    automation: track.development.automation.filter(curve => curve.target === 'filterFrequency'),
                    steps: [], patterns: [], sections: [], snapshots: [], snapshotCues: [], samples: [], sends: {},
                  }, baseMidi: track.filterFrequency } : undefined,
            },
          } as Parameters<PitchEnvelopeSynth['set']>[0];
          // PolySynth.set typings only expose base SynthOptions; PitchEnvelopeSynth accepts the extras.
          const synth = this.ensureTrackSynth(chain, track);
          if (synth instanceof MonoGlideSynth) {
            synth.set(voiceOptions);
            synth.setGlide({
              time: track.glideTime,
              mode: track.glideMode as GlideMode,
              constantRate: track.glideConstantRate,
              curve: track.glideCurve as GlideCurve,
              legato: track.monoLegato,
            });
          } else {
            (synth as TonewheelPolySynth).set(voiceOptions as Parameters<TonewheelPolySynth['set']>[0]);
          }
          chain.lastAppliedPartials = partials;
          if (this.isChoirWaveform(this.getEffectiveTrackWaveform(track))) {
            this.updateChoirFormantBank(this.getEffectiveTrackWaveform(track), this.ensureTrackChoirBank(chain).formants);
          }
          if (['additive', 'partial-bank'].includes(resolveSynthMode(track)) && track.breathEnabled) {
            this.ensureTrackBreathGain(chain).gain.value = this.dbToGain(track.breathLevel);
          }
        }
        if (chain.synthGain) {
          const now = Tone.now();
          chain.synthGain.gain.cancelScheduledValues(now);
          chain.synthGain.gain.setValueAtTime(1, now);
        }
      }
      this.syncTonewheelModulationLoop(track, chain);

      if (track.filterEnabled && track.trackKind === 'rhythmic') {
        setFilterSettings(this.ensureTrackFilter(chain), {
          type: track.filterType as BiquadFilterType,
          frequency: this.midiToFrequency(track.filterFrequency),
          rolloff: track.filterRolloff as -12 | -24 | -48 | -96,
          Q: track.filterQ,
          gain: track.filterGain,
        });
      }
      chain.filterLfo?.set({
        enabled: track.filterEnabled && track.trackKind === 'rhythmic' && track.filterLfoEnabled,
        frequencyHz: getLfoFrequencyHz({
          sync: track.filterLfoSync, rateHz: track.filterLfoRateHz,
          syncRate: track.filterLfoRate, bpm: this.bpm,
        }),
        cycleBeats: !chain.sourceBus.context.isOffline && track.filterLfoSync
          ? getLfoSyncRateSeconds(track.filterLfoRate, 60) : undefined,
        amount: track.filterLfoAmount,
        waveform: track.filterLfoWaveform as LfoWaveform,
        initPhase: track.filterLfoInitPhase,
        retrigger: track.filterLfoRetrigger,
        a4: this.a4,
      });
      chain.limiterGain.gain.value = this.dbToGain(track.limiterGain);
      if (track.tremoloEnabled) {
        const tremolo = this.ensureTrackTremolo(chain, track);
        tremolo.set({
          frequency: track.tremoloFrequency,
          depth: this.clampNormalRange(track.tremoloDepth),
          wet: 1,
        });
        setTremoloSpread(tremolo, track.tremoloSpread);
      }
      if (track.vibratoEnabled) {
        this.ensureTrackVibrato(chain, track).set({
          frequency: track.vibratoFrequency,
          depth: this.clampNormalRange(track.vibratoDepth),
          wet: 1,
        });
      }
      if (track.echoEnabled) {
        this.ensureTrackEcho(chain).set({
          // Tone rejects a delay time above the node's maxDelay, which would abort playback.
          delayTime: Math.min(this.getEchoDelaySeconds(track.echoDelay), chain.maxDelay),
          feedback: this.clampNormalRange(track.echoFeedback),
          wet: track.trackKind === 'rhythmic' ? 1 : this.dbToWetMix(track.echoWet),
        });
      }
      chain.echoReturnGain.gain.value = this.dbToGain(track.echoWet);
      if (track.chorusEnabled) {
        const chorus = this.ensureTrackChorus(chain);
        chorus.set({
          frequency: this.getModulationRateHz(track.chorusRate),
          delayTime: track.chorusDelay,
          depth: this.clampNormalRange(track.chorusDepth),
          feedback: this.clampNormalRange(track.chorusFeedback),
          wet: this.dbToWetMix(track.chorusWet),
        });
        setChorusSpread(chorus, track.chorusSpread);
      }
      if (track.flangerEnabled) {
        const flangerDelaySeconds = track.flangerDelay / 1000;
        const flangerSweepSeconds = flangerDelaySeconds * this.clampNormalRange(track.flangerDepth);
        const flanger = this.ensureTrackFlanger(chain);
        chain.flangerLfo!.set({
          frequency: this.getModulationRateHz(track.flangerRate),
          min: Math.max(0.00005, flangerDelaySeconds - flangerSweepSeconds),
          max: Math.min(FLANGER_MAX_DELAY_SECONDS, flangerDelaySeconds + flangerSweepSeconds),
        });
        flanger.set({
          feedback: this.clampNormalRange(track.flangerFeedback),
          wet: this.dbToWetMix(track.flangerWet),
        });
      }
      if (track.phaserEnabled) {
        this.ensureTrackPhaser(chain).apply({
          frequency: this.getModulationRateHz(track.phaserRate),
          sweepOctaves: (track.phaserDepth / 100) * PHASER_MAX_SWEEP_OCTAVES,
          Q: track.phaserQ,
          feedback: track.phaserFeedback,
          wet: this.dbToWetMix(track.phaserWet),
        });
      }
      chain.outputGain.gain.value = this.dbToGain(track.gain);
      this.applyTrackMixState(track, chain);
      chain.dryGain.gain.value = this.dbToGain(this.reverbDry);
      chain.reverbSend.gain.value = this.reverbEnabled ? this.dbToGain(track.reverbWet + this.reverbWet) : 0;
      const context = chain.sourceBus.context;
      configureRealtimeScheduling(context);
      if (routingSignature !== chain.routingSignature) {
        this.routeTrackAudioChain(track, chain);
        chain.routingSignature = routingSignature;
        // Enabled modulators start once in their constructors. Rewiring must not
        // reset their phase or resurrect a disabled effect.
      }
    },
    /**
     * Everything that feeds `synth.set()` / `noiseSynth.set()`. Applying voice settings
     * fans out across every pooled voice, so it only runs when this signature changes.
     */
    getTrackVoiceSignature(track: PresetTrackData): string {
      const generator = normalizePartialGenerator(track.partialGenerator);
      const hasGenericWavetable = track.tonewheelWavetable.enabled
        && track.tonewheelWavetable.configurations.some((configuration) => configuration.source);
      return [
        this.getEffectiveTrackWaveform(track),
        JSON.stringify(normalizeSynthEngine(track)),
        JSON.stringify(generator),
        generator.type === 'tonewheel' ? track.tonewheelDrawbars : '',
        generator.type === 'tonewheel' || hasGenericWavetable ? JSON.stringify(track.tonewheelWavetable) : '',
        track.breathEnabled,
        track.breathLevel,
        track.breathHarmonic,
        track.unisonVoices,
        track.unisonDetune,
        track.attack,
        track.decay,
        track.sustain,
        track.release,
        track.pitchEnvelopeAttack,
        track.pitchEnvelopeDecay,
        track.pitchEnvelopeSustain,
        track.pitchEnvelopeRelease,
        track.pitchEnvelopeAmount,
        track.pitchEnvelopeShape,
        track.filterEnabled,
        track.filterType,
        track.filterFrequency,
        track.filterRolloff,
        track.filterQ,
        track.filterGain,
        track.filterKeyFollow,
        track.filterEnvelopeAttack,
        track.filterEnvelopeDecay,
        track.filterEnvelopeSustain,
        track.filterEnvelopeRelease,
        track.filterEnvelopeAmount,
        track.filterLfoEnabled,
        track.filterLfoSync,
        track.filterLfoRateHz,
        track.filterLfoRate,
        track.filterLfoAmount,
        track.filterLfoWaveform,
        track.filterLfoInitPhase,
        track.filterLfoRetrigger,
        this.developmentSchedule ? JSON.stringify(track.development?.automation) : '',
        track.polyphony,
        track.glideTime,
        track.glideMode,
        track.glideConstantRate,
        track.glideCurve,
        track.monoLegato,
      ].join('|');
    },
    applyTonewheelModulation(track: PresetTrackData, chain: TrackAudioChain, timeSeconds: number) {
      if (!chain.synth || resolveSynthMode(track) !== 'additive') {
        return;
      }
      const partials = this.getTonewheelPartials(track, timeSeconds, chain.modulationNoteStartSeconds, chain.preparedWavetable);
      if (partials === chain.lastAppliedPartials || (partials.length === chain.lastAppliedPartials?.length
        && partials.every((value, index) => value === chain.lastAppliedPartials![index]))) {
        return;
      }
      const oscillator = {
        partials,
        volume: this.getPartialOscillatorVolume(track, partials),
      };
      if (chain.synth instanceof MonoGlideSynth) {
        chain.synth.set({ oscillator } as unknown as Parameters<PitchEnvelopeSynth['set']>[0]);
      } else {
        (chain.synth as TonewheelPolySynth).set({ oscillator } as Parameters<TonewheelPolySynth['set']>[0]);
      }
      chain.lastAppliedPartials = partials;
    },
    syncTonewheelModulationLoop(track: PresetTrackData, chain: TrackAudioChain) {
      const generator = normalizePartialGenerator(track.partialGenerator);
      const hasGenericWavetable = track.tonewheelWavetable.configurations.some((configuration) => configuration.source);
      const hasActiveRoutes = track.tonewheelWavetable.enabled
        && (generator.type === 'tonewheel' || hasGenericWavetable)
        && (track.tonewheelWavetable.lfos ?? []).some((lfo) => (
          lfo.enabled && lfo.depth > 0 && lfo.routes.some((amount) => amount !== 0)
        ));
      if (!hasActiveRoutes || track.trackKind === 'rhythmic' || resolveSynthMode(track) !== 'additive') {
        chain.wavetableLfoLoop?.dispose();
        chain.wavetableLfoLoop = null;
        return;
      }
      if (!chain.wavetableLfoLoop) {
        chain.wavetableLfoLoop = markRaw(new Tone.Loop((time) => {
          const currentTrack = chain.modulationTrack;
          if (currentTrack) {
            // PolySynth releases a voice only after its source/tail has ended.
            // The note trigger applies the current absolute-time spectrum before
            // each attack, so silent pools need no intermediate preparations.
            // Keep offline updates eager and mono/glide lifecycles unchanged.
            if (!chain.sourceBus.context.isOffline && chain.synth instanceof Tone.PolySynth
              && chain.synth.activeVoices === 0) return;
            this.applyTonewheelModulation(
              currentTrack,
              chain,
              chain.sourceBus.context.transport.getSecondsAtTime(time),
            );
          }
        }, 1 / 30));
        chain.wavetableLfoLoop.start(0);
      }
    },
    disposeDisabledTrackEffects(track: PresetTrackData, chain: TrackAudioChain) {
      if (!track.flangerEnabled && chain.flangerLfo) {
        chain.flangerLfo.dispose();
        chain.flangerLfo = null;
      }
      const effects = [
        ['vibrato', track.vibratoEnabled], ['tremolo', track.tremoloEnabled],
        ['chorus', track.chorusEnabled], ['flanger', track.flangerEnabled],
        ['phaser', track.phaserEnabled],
      ] as const;
      for (const [key, enabled] of effects) {
        if (!enabled && chain[key]) {
          chain[key]!.disconnect();
          chain[key]!.dispose();
          chain[key] = null;
          chain.routingSignature = '';
        }
      }
    },
    updateSynths(trackId?: string, createMissingChains = true) {
      const activeTrackIds = new Set(this.tracks.map((track) => track.id));
      for (const [existingTrackId, chain] of Object.entries(this.trackSynths)) {
        if (!activeTrackIds.has(existingTrackId)) {
          this.disposeTrackChain(chain);
          delete this.trackSynths[existingTrackId];
        }
      }

      this.updateReverbChain();

      const tracksToUpdate = trackId
        ? this.tracks.filter((track) => track.id === trackId)
        : this.tracks;

      for (const track of tracksToUpdate) {
        const existing = this.trackSynths[track.id];
        if (!existing && !createMissingChains) {
          continue;
        }
        if (existing) this.updateTrackChainSettings(track, existing);
        else this.getOrCreateTrackChain(track);
      }
      if (this.isRunning) void this.syncSidechains().catch(error => this.showPlaybackErrorMessage(String(error)));
    },
    syncSidechains() {
      const generation = this.playbackGeneration;
      return syncDetectors(this.tracks, this.trackSynths, () => generation === this.playbackGeneration);
    },
    updateTrackTempoEffects(track: PresetTrackData, chain: TrackAudioChain, when: number) {
      chain.chorus?.frequency.setValueAtTime(this.getModulationRateHz(track.chorusRate), when);
      chain.flangerLfo?.frequency.setValueAtTime(this.getModulationRateHz(track.flangerRate), when);
      chain.phaser?.lfo.frequency.setValueAtTime(this.getModulationRateHz(track.phaserRate), when);
      if (chain.echo) {
        const delay = this.getEchoDelaySeconds(track.echoDelay);
        if (delay > chain.maxDelay && chain.maxDelay < 179) {
          this.updateTrackChainSettings(track, chain);
          return;
        }
        const delayTime = chain.echo.delayTime;
        delayTime.cancelAndHoldAtTime(when);
        delayTime.linearRampToValueAtTime(Math.min(chain.maxDelay, delay), when + 0.02);
      }
    },
    async getMidi(): Promise<Midi> {
      if (usesDevelopment(this.getDraftData())) {
        const { generateDevelopedMidi } = await import('./audio/developmentRender');
        return new Midi(await generateDevelopedMidi(this.getDraftData()));
      }
      const midi = new Midi();
      
      midi.header.setTempo(this.bpm);
      const totalLoopDuration = this.getLoopDurationSecondsFromTrackLengths();

      for (const entry of this.allTrackActualNotes) {
        const events = this.buildTrackEvents(entry.track, entry.notes, totalLoopDuration, entry.trackIndex, entry.noteVelocities, entry.drumVoiceIds);
        if (events.length === 0) {
          continue;
        }

        const track = midi.addTrack();
        track.channel = entry.track.midiChannel - 1;

        for (const event of events) {
          for (let noteIndex = 0; noteIndex < event.notes.length; noteIndex += 1) {
            const note = event.notes[noteIndex];
            track.addNote({
              midi: note,
              time: event.time,
              duration: event.duration,
              velocity: event.noteVelocities?.[noteIndex] ?? event.velocity,
            });
          }
        }
      }
      
      return midi;
    },
    async toggleSequencer() {
      if (this.isRunning || this.isStarting) {
        this.stopSequencer();
      } else {
        this.startSequencer();
      }
    },
    stopTrackLoops() {
      this.developmentSendCleanup?.(); this.developmentSendCleanup = null;
      if (this.developmentEndEvent !== null) {
        Tone.getTransport().clear(this.developmentEndEvent); this.developmentEndEvent = null;
      }
      if (this.developmentEndTimer !== null) {
        Tone.getContext().clearTimeout(this.developmentEndTimer); this.developmentEndTimer = null;
      }
      // These parts are disposed immediately. An explicit origin avoids Tone's
      // current transport tick rounding slightly below zero just after Start.
      for (const loop of Object.values(this.trackLoops)) {
        loop.stop(0);
        loop.dispose();
      }
      this.trackLoops = markRaw({});
      for (const loop of Object.values(this.trackFadeLoops)) {
        loop.stop(0);
        loop.dispose();
      }
      this.trackFadeLoops = markRaw({});
      this.activeTrackFades.clear();
      // A restart must not glide in from the pitch that was playing when the transport stopped.
      for (const chain of Object.values(this.trackSynths)) {
        chain.fadeGain.gain.cancelScheduledValues(Tone.now());
        chain.fadeGain.gain.value = 1;
        chain.drumReverbFadeGain.gain.cancelScheduledValues(Tone.now());
        chain.drumReverbFadeGain.gain.value = 1;
        chain.soundingNotes.length = 0;
        if (chain.synth instanceof MonoGlideSynth) {
          chain.synth.resetGlide();
        }
      }
    },
    scheduleTrackFadeEnvelope(
      track: PresetTrackData,
      trackNotes: number[][],
      gain: TrackAudioChain['fadeGain']['gain'],
      startTime: number,
      additionalGain?: TrackAudioChain['fadeGain']['gain'],
    ) {
      const activeDuration = this.developmentSchedule
        ? trackDurationBeats(track) * 60 / this.bpm - this.getTrackDelaySeconds(track)
        : track.repeats * this.getTrackRepeatDuration(track, trackNotes);
      const barSeconds = this.getTrackBarSeconds(track);
      const points = buildTrackFadeEnvelope(
        activeDuration,
        track.fadeIn * barSeconds,
        track.fadeOut * barSeconds,
      );
      for (const targetGain of additionalGain ? [gain, additionalGain] : [gain]) {
        if (points.length === 0) {
          targetGain.setValueAtTime(1, startTime);
          continue;
        }

        targetGain.setValueAtTime(points[0].gain, startTime + points[0].time);
        for (const point of points.slice(1)) {
          targetGain.linearRampToValueAtTime(point.gain, startTime + point.time);
        }
      }
    },
    scheduleTrackLoopRebuild() {
      if (!this.isRunning) {
        return;
      }

      if (this.rebuildTrackLoopsTimer !== null) {
        window.clearTimeout(this.rebuildTrackLoopsTimer);
      }

      this.rebuildTrackLoopsTimer = window.setTimeout(() => {
        this.rebuildTrackLoopsTimer = null;
        this.rebuildTrackLoops();
      }, 90);
    },
    rebuildTrackLoops() {
      if (!this.isRunning) {
        return;
      }

      if (this.rebuildTrackLoopsTimer !== null) {
        window.clearTimeout(this.rebuildTrackLoopsTimer);
        this.rebuildTrackLoopsTimer = null;
      }

      this.stopTrackLoops();

      const transport = Tone.getTransport();
      // Convert the resolved events to ticks once. A developed arrangement keeps
      // the tempo at which its event data was resolved for subsequent rebuilds.
      const scheduleBpm = this.developmentSchedule ? this.developmentSchedule.beats / this.developmentSchedule.duration * 60 : this.bpm;
      const totalLoopDuration = this.developmentSchedule?.duration ?? this.loopDurationSeconds;
      const ticksPerSecond = transport.PPQ * scheduleBpm / 60;
      const loopEnd = { '4n': totalLoopDuration * scheduleBpm / 60 };

      for (const entry of this.allTrackActualNotes) {
        if (!this.isTrackAudible(entry.track.id)) {
          continue;
        }

        const events = this.buildTrackEvents(entry.track, entry.notes, totalLoopDuration, entry.trackIndex,
          entry.noteVelocities, entry.drumVoiceIds);
        if (events.length === 0) {
          continue;
        }

        const trackId = entry.track.id;
        const part = markRaw(new Tone.Part<[Tone.Unit.Time, TrackScheduledEvent]>((when, event) => {
          const duration = transport.bpm.getDurationOfTicks(event.duration * ticksPerSecond, when);
          this.playTrackStep(this.trackById.get(trackId) ?? entry.track, { ...event, duration }, when);
        }, events.map(event => [{ '4n': event.time * scheduleBpm / 60 }, event])));
        part.loop = !this.developmentSchedule;
        part.loopStart = 0;
        part.loopEnd = loopEnd;
        part.start(0);
        this.trackLoops[entry.track.id] = part;

        if (!this.useMidiOutput && (entry.track.fadeIn > 0 || entry.track.fadeOut > 0)) {
          const fadePart = markRaw(new Tone.Part<{ time: Tone.Unit.Time }>((when) => {
            const currentTrack = this.trackById.get(trackId) ?? entry.track;
            const chain = this.getOrCreateTrackChain(currentTrack);
            const startTick = transport.bpm.getTicksAtTime(when);
            const barTicks = currentTrack.numerator * transport.PPQ;
            const activeBeats = this.developmentSchedule && currentTrack.development?.enabled && currentTrack.development.sections.length
              ? trackDurationBeats(currentTrack) - currentTrack.delay * currentTrack.numerator
              : currentTrack.repeats * (this.computeActualNotes(currentTrack).length / currentTrack.denominator
                + (currentTrack.paddingBefore + currentTrack.paddingAfter) * currentTrack.numerator);
            const activeTicks = activeBeats * transport.PPQ;
            const fadeIn = currentTrack.fadeIn * barTicks;
            const fadeOut = currentTrack.fadeOut * barTicks;
            const points = buildTrackFadeEnvelope(activeTicks, fadeIn, fadeOut);
            const schedule = (time: number) => {
              const elapsed = Math.max(0, transport.bpm.getTicksAtTime(time) - startTick);
              if (elapsed >= activeTicks) return;
              for (const gain of [chain.fadeGain.gain, chain.drumReverbFadeGain.gain]) {
                if (time === when) gain.cancelScheduledValues(time);
                else gain.cancelAndHoldAtTime(time);
                gain.setValueAtTime(getTrackFadeGain(elapsed, activeTicks, fadeIn, fadeOut), time);
                for (const point of points) {
                  if (point.time <= elapsed) continue;
                  gain.linearRampToValueAtTime(point.gain, transport.bpm.getTimeOfTick(startTick + point.time));
                }
              }
            };
            this.activeTrackFades.set(trackId, schedule);
            schedule(when);
          }, [{ time: { '4n': entry.track.delay * entry.track.numerator } }]));
          fadePart.loop = !this.developmentSchedule;
          fadePart.loopStart = 0;
          fadePart.loopEnd = loopEnd;
          fadePart.start(0);
          this.trackFadeLoops[entry.track.id] = fadePart;
        }
      }
      if (this.developmentSchedule && !this.useMidiOutput) {
        this.developmentSendCleanup = scheduleLiveDevelopmentSends(Tone.getContext(), this.getDraftData(),
          new Map(Object.entries(this.trackSynths).map(([id, chain]) => [id, chain.reverbSend])), this.trackSynths);
      }
      if (this.developmentSchedule) {
        const generation = this.playbackGeneration;
        const tail = Math.max(2, ...this.tracks.map(track => Math.max(track.release, track.filterEnvelopeRelease)),
          ...this.developmentSchedule.tracks.flatMap(({ track, events }) => events.map(event =>
            Number(event.locks?.release ?? event.settings?.release ?? track.release))),
          this.reverbEnabled ? this.reverbPreDelay + this.reverbDecay : 0,
          ...this.tracks.map(track => track.echoEnabled ? this.getEchoDelaySeconds(track.echoDelay) * (1 + track.echoFeedback * 8) : 0));
        const context = transport.context;
        this.developmentEndEvent = transport.scheduleOnce(when => {
          this.developmentEndTimer = context.setTimeout(() => {
            if (generation === this.playbackGeneration) this.stopSequencer();
          }, when + tail - context.currentTime);
        }, loopEnd);
      }
    },
    showPlaybackErrorMessage(message: string) {
      this.playbackErrorMessage = message;
      this.showPlaybackError = true;
    },
    setupAudioContextResumeOnInteraction() {
      const handler = () => {
        if (this.isRunning && Tone.getContext().state !== 'running') {
          Tone.start().catch((error) => {
            console.warn('Failed to resume audio context on interaction:', error);
          });
        }
      };
      this.audioContextResumeHandler = handler;
      document.addEventListener('click', handler, { once: true });
      document.addEventListener('touchstart', handler, { once: true });
      document.addEventListener('keydown', handler, { once: true });
    },
    async applyLiveBuffering(mode: LiveBuffering) {
      if (this.isRunning || this.isStarting || this.isExporting || mode === this.liveBuffering
        || (mode !== 'interactive' && mode !== 'playback' && mode !== 'extended')) return;
      this.isStarting = true;
      const oldContext = Tone.getContext() as Tone.Context;
      let next: Tone.Context | undefined;
      try {
        next = createLiveContext(mode);
        await this.audioSleep?.cancel();
        this.audioSleep = null;
        if (this.rebuildTrackLoopsTimer !== null) {
          clearTimeout(this.rebuildTrackLoopsTimer); this.rebuildTrackLoopsTimer = null;
        }
        this.stopTrackLoops();
        oldContext.transport.stop();
        for (const chain of Object.values(this.trackSynths)) this.disposeTrackChain(chain);
        this.trackSynths = markRaw({});
        if (this.reverbChain) disposeReverbAudioChain(this.reverbChain as ReverbAudioChain);
        this.reverbChain = null;
        disposeMasterBus(oldContext);
        Tone.setContext(next);
        this.lastScheduledAudioEnd = 0;
        this.liveBuffering = mode;
        this.applyRealtimeSettings({ createMissingChains: false });
        if (!saveLiveBuffering(mode)) this.showNotice('Buffering applied, but this browser could not save the preference.', 'warning');
        await oldContext.close();
        oldContext.dispose();
      } catch (error) {
        if (next && Tone.getContext() !== next) { await next.close(); next.dispose(); }
        this.showPlaybackErrorMessage(`Could not change audio buffering: ${String(error)}`);
      } finally { this.isStarting = false; }
    },
    async startSequencer() {
      if (this.isRunning || this.isStarting) {
        return;
      }

      this.isStarting = true;
      this.playbackPreparation = 'PREPARING';
      const generation = ++this.playbackGeneration;
      let developmentSignal: AbortSignal | undefined;
      try {
        await this.audioSleep?.cancel();
        this.audioSleep = null;
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            await Tone.start();
            if (Tone.getContext().state === 'running') {
              break;
            }
            await new Promise((resolve) => window.setTimeout(resolve, 50));
          } catch (error) {
            lastError = error;
            await new Promise((resolve) => window.setTimeout(resolve, 100));
          }
        }

        if (generation !== this.playbackGeneration) return;
        if (Tone.getContext().state !== 'running') {
          throw lastError instanceof Error ? lastError : new Error('Audio context did not resume.');
        }

        if (usesDevelopment(this.getDraftData())) {
          const project = this.getDraftData();
          const controller = markRaw(new AbortController());
          this.developmentController = controller;
          developmentSignal = controller.signal;
          if (this.useMidiOutput || canPlayDevelopmentLive(project)) {
            const resolved = await resolveProjectEvents(project);
            controller.signal.throwIfAborted();
            this.developmentSchedule = markRaw(resolved);
            this.developmentController = null;
          } else {
            const rendered = await renderBrowserDevelopment(project, { signal: controller.signal, retainStems: false,
              onProgress: ({ completed, total, stage }) => {
                if (!controller.signal.aborted) this.playbackPreparation = `PREPARING ${Math.round(completed / total * 100)}% · ${stage}`;
              },
              mutedTrackIds: project.tracks.filter(track => !this.audibleTrackIds.has(track.id)).map(track => track.id) });
            controller.signal.throwIfAborted();
            this.developmentPlayer?.dispose(); this.developmentPlayer = null;
            const buffer = Tone.getContext().createBuffer(2, rendered.preMaster[0].length, rendered.sampleRate);
            buffer.copyToChannel(new Float32Array(rendered.preMaster[0]), 0); buffer.copyToChannel(new Float32Array(rendered.preMaster[1]), 1);
            setMasterGainDb(getMasterBus(), this.masterGain);
            await setMasterPulse(getMasterBus(), this.masterPulse, this.bpm);
            controller.signal.throwIfAborted();
            const player = markRaw(new Tone.Player({ url: buffer, onstop: () => {
              this.isRunning = false; this.developmentController=null; this.scheduleAudioSleep();
              window.setTimeout(()=>{if(this.developmentPlayer===player&&!this.isRunning){player.dispose();this.developmentPlayer=null;}},0);
            } }));
            player.connect(getMasterBus().input); this.developmentPlayer = player;
            const start = Tone.now();
            resetMasterPulse(getMasterBus(), start);
            this.isRunning = true; player.start(start); return;
          }
        }

        // Build every audible graph and voice pool before the transport starts. Creating
        // them in first-note callbacks can consume more than the whole lookahead window.
        if (!this.useMidiOutput) await prepareProjectGenerators(Tone.getContext(),
          this.tracks.filter(track => track.trackKind === 'melodic' && this.audibleTrackIds.has(track.id)), this.studio?.assets ?? []);
        if (generation !== this.playbackGeneration) return;
        resetLiveScheduling(Tone.getContext());
        this.applyRealtimeSettings({ rebuildLoops: false, createMissingChains: true });
        if (!this.useMidiOutput) await this.syncSidechains();
        await setMasterPulse(getMasterBus(), this.masterPulse, this.bpm);
        if (generation !== this.playbackGeneration) return;
        this.isRunning = true;
        this.rebuildTrackLoops();
        Tone.getTransport().seconds = 0;
        Tone.getTransport().start();
      } catch (error) {
        if (developmentSignal?.aborted) return;
        this.developmentController = null;
        console.error('Unable to start audio playback:', error);
        this.isRunning = false;
        stopLiveDiagnostics(Tone.getContext());
        this.stopTrackLoops();
        Tone.getTransport().stop();
        this.scheduleAudioSleep();
        const message = error instanceof Error ? error.message : String(error);
        this.showPlaybackErrorMessage(`Audio playback could not start: ${message}`);
      } finally {
        this.isStarting = false;
      }
    },
    stopSequencer() {
      this.playbackGeneration++;
      this.developmentController?.abort(); this.developmentController = null;
      this.developmentSchedule = null;
      this.developmentPlayer?.stop(); this.developmentPlayer?.dispose(); this.developmentPlayer = null;
      this.isRunning = false;
      this.stopTrackLoops();
      Tone.getTransport().stop();
      Tone.getTransport().seconds = 0;
      stopLiveDiagnostics(Tone.getContext());
      this.scheduleAudioSleep();
    },
    invalidateDevelopmentPlayback() {
      if (this.developmentController || this.developmentPlayer || (this.developmentSchedule && this.isRunning)) {
        this.stopSequencer();
      }
      this.developmentSchedule = null;
    },
    handleStudioProjectChange(project: PresetData) {
      if (this.isRunning) this.stopSequencer();
      this.applyDraftData(project, { preserveTrackMixStates: true }); this.refreshDirtyState();
    },
    scheduleAudioSleep() {
      // Repeated Stop retains the same pending suspend so Play can await it.
      if (this.audioSleep) return;
      const context = Tone.getContext();
      // A full delay/predelay window prevents sleeping between sparse echoes.
      // Test both output channels, and require sustained silence below -120 dBFS.
      const effectGap = Math.max(1, ...this.tracks.filter(track => this.trackSynths[track.id]?.echo)
        .map(track => this.getEchoDelaySeconds(track.echoDelay)));
      const reverbGap = this.reverbEnabled ? this.reverbPreDelay + this.reverbDecay : 0;
      const sleep = sleepWhenSilent(context, getMasterBus(context).clipper,
        Math.max(context.currentTime + context.lookAhead, this.lastScheduledAudioEnd),
        Math.max(1, effectGap + reverbGap + 0.1));
      this.audioSleep = sleep ? markRaw(sleep) : null;
    },
    playTrackStep(track: PresetTrackData, event: TrackScheduledEvent, when: Tone.Unit.Seconds) {
      const finishDiagnostic = beginLiveScheduling(Tone.getContext(), when, track.id, event.notes.length);
      try {
      if (!this.audibleTrackIds.has(track.id)) {
        return;
      }

      const developed=usesDevelopment({tracks:this.tracks,studio:this.studio});
      const arr = developed&&track.trackKind!=='rhythmic'
        ? limitPolyphony(event.notes,track.polyphony):event.notes;
      if (arr.length === 0) {
        return;
      }

      const vel = event.velocity;
      const noteDuration = event.duration;
      const noteVelocities = event.noteVelocities;
      const drumVoiceIds = event.drumVoiceIds;

      if (this.useMidiOutput) {
        if (developed && track.trackKind !== 'rhythmic' && track.polyphony === 1 && this.midiOutput) {
          const glide = Number(event.locks?.glideTime ?? event.settings?.glideTime ?? track.glideTime);
          const time = performance.now() + Math.max(0, (Number(when) - Tone.now()) * 1000);
          this.midiOutput.send([0xb0 + track.midiChannel - 1, 65, glide > 0 ? 127 : 0], time);
          this.midiOutput.send([0xb0 + track.midiChannel - 1, 5, Math.round(Math.min(1, glide / 5) * 127)], time);
        }
        for (let index = 0; index < arr.length; index += 1) {
          this.playNoteWithMidi(arr[index], noteVelocities?.[index] ?? vel, noteDuration, when, track.midiChannel);
        }
        return;
      }

      const chain = this.getOrCreateTrackChain(track);
      this.lastScheduledAudioEnd = Math.max(this.lastScheduledAudioEnd,
        when + noteDuration + Math.max(Number(event.locks?.release ?? event.settings?.release ?? track.release), track.filterEnvelopeRelease));
      this.scheduleFilterEnvelope(track, arr, when, noteDuration, chain);
      if (track.trackKind === 'rhythmic') {
        for (let index = 0; index < arr.length; index += 1) {
          const voiceId = drumVoiceIds?.[index];
          const instrument = voiceId ? chain.drumInstruments[voiceId] : undefined;
          this.chokeDrumXorGroup(chain, voiceId, when);
          instrument?.trigger(when, noteVelocities?.[index] ?? vel, noteDuration);
        }
      } else {
        const envelope = this.developmentSchedule ? Object.fromEntries(
          (['attack', 'decay', 'sustain', 'release'] as const).map(key => [key,
            Number(event.locks?.[key] ?? event.settings?.[key] ?? track[key])])) as { attack: number; decay: number; sustain: number; release: number } : undefined;
        this.triggerTrackVoice(track, chain, arr, `${noteDuration}s`, when, vel, undefined, envelope);
      }
      } finally {
        finishDiagnostic();
      }
    },
    downloadLiveDiagnostics() {
      const data = exportLiveDiagnostics({ appVersion,
        project: { bpm: this.bpm, tracks: this.tracks.map(track => {
          const synth = this.trackSynths[track.id]?.synth;
          return { id: track.id,
            kind: track.trackKind, synthMode: resolveSynthMode(track), polyphony: track.polyphony,
            liveVoiceLimit: synth instanceof Tone.PolySynth ? synth.maxPolyphony : synth ? 1 : 0,
            activeVoices: synth instanceof Tone.PolySynth ? synth.activeVoices : synth ? 1 : 0,
            release: track.release, effects: ['filter', 'tremolo', 'vibrato', 'chorus', 'flanger', 'phaser', 'echo']
              .filter(name => Boolean((track as unknown as Record<string, unknown>)[`${name}Enabled`])) };
        }) } });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = `GateRunner-playback-diagnostics-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      a.click(); URL.revokeObjectURL(url);
    },

    async downloadMIDI() {
      if (this.isExporting || this.isStarting) {
        return;
      }

      this.transportMenuOpen = false;
      this.startExport('midi', 'Preparing MIDI export...');
      try {
        this.exportProgress = 30;
        this.exportStatus = 'Building MIDI data...';
        const midi = await this.getMidi();
        this.exportProgress = 70;
        this.exportStatus = 'Encoding MIDI...';
        const data = midi.toArray();
        const blob = new Blob([Uint8Array.from(data)], { type: 'audio/midi' });
        this.exportProgress = 90;
        this.exportStatus = 'Downloading MIDI...';
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `GateRunner-${this.currentPresetFilenamePart()}-${this.formattedDate().toString()}-${this.forte}-${this.bpm}bpm.mid`;
        a.click();

        URL.revokeObjectURL(url);
        this.exportProgress = 100;
        this.exportStatus = 'MIDI export complete.';
      } catch (error) {
        console.error('Failed to export MIDI:', error);
        this.showNotice('MIDI export failed. Please try again.', 'error');
      } finally {
        this.finishExport();
      }
    },
    async downloadWAV() {
      if (this.isExporting || this.isStarting) {
        return;
      }

      this.transportMenuOpen = false;
      this.startExport('wav', 'Preparing WAV export...');
      const controller = markRaw(new AbortController());
      this.wavExportController = controller;
      try {
        await this.$nextTick();
        // Vue has flushed here, but the browser still needs a frame to paint the dialog.
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
        });

        controller.signal.throwIfAborted();
        const data = await this.renderMixWav(controller.signal);
        controller.signal.throwIfAborted();
        this.setWavExportProgress(98, 'Finalizing download...');
        const blob = new Blob([data.buffer as ArrayBuffer], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `GateRunner-${this.currentPresetFilenamePart()}-${this.formattedDate().toString()}-${this.forte}-${this.bpm}bpm-mix.wav`;
        a.click();

        URL.revokeObjectURL(url);
        this.setWavExportProgress(100, 'WAV export complete.');
      } catch (error) {
        if (controller.signal.aborted) {
          this.showNotice('WAV export cancelled.', 'info');
          return;
        }
        console.error('Failed to export WAV:', error);
        this.showNotice('WAV export failed. Please try again.', 'error');
      } finally {
        this.finishExport();
      }
    }
  },
  async beforeMount() {
      await PCS12.init();
      const arr = Array.from(PCS12.getChords()).map(c => c.toString());
      arr.sort(PCS12.ReverseForteStringComparator);
      this.allChords=arr;
      this.applyRealtimeSettings();
  },
  beforeUnmount() {
    this.wavExportController?.abort();
    window.removeEventListener('keydown', this.handleWorkspaceKey);
    this.workspaceMedia.removeEventListener('change', this.updateWorkspaceSize);
    if (this.playbackTimer !== null) window.clearInterval(this.playbackTimer);
    if (this.audioContextResumeHandler) {
      document.removeEventListener('click', this.audioContextResumeHandler);
      document.removeEventListener('touchstart', this.audioContextResumeHandler);
      document.removeEventListener('keydown', this.audioContextResumeHandler);
    }
    if (this.rebuildTrackLoopsTimer !== null) {
      window.clearTimeout(this.rebuildTrackLoopsTimer);
      this.rebuildTrackLoopsTimer = null;
    }
    this.stopSequencer();
    void this.audioSleep?.cancel();
    this.audioSleep = null;
    for (const chain of Object.values(this.trackSynths)) {
      this.disposeTrackChain(chain);
    }
    this.trackSynths = markRaw({});
    if (this.reverbChain) {
      disposeReverbAudioChain(this.reverbChain as ReverbAudioChain);
      this.reverbChain = null;
    }
  },
  async mounted() {
    this.workspaceMedia.addEventListener('change', this.updateWorkspaceSize);
    this.applyRealtimeSettings();
    if (this.useMidiOutput) {
      await this.initializeMidi();
    }

    window.addEventListener('keydown', this.handleWorkspaceKey);
    this.setupAudioContextResumeOnInteraction();
  }
});
</script>
