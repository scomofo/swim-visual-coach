import { create } from 'zustand';
import { DRILLS, DRILL_ORDER } from '../data/drills';
import { getProfile } from '../lib/swim/profiles';
import { FRAME_SECONDS, nextPhaseTime } from '../lib/swim/timeline';
import { IDLE_DRAG } from '../lib/swim/drag';
import {
  NARRATION_RATE,
  loadSpeechRate,
  storeSpeechRate,
  loadStoredVoice,
  storeVoice,
} from '../lib/narration';

export const PROGRESS_KEY = 'swim-visual-coach-progress-v3';
export const LEGACY_PROGRESS_KEY = 'swim-visual-coach-progress-v2';
export const ONBOARD_KEY = 'swim-visual-coach-onboard-v1';
export const SESSION_KEY = 'swim-visual-coach-last-drill-v1';

function readProgress(key) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(key));
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
    return Object.fromEntries(
      DRILL_ORDER.filter((id) => stored[id] === true).map((id) => [id, true]),
    );
  } catch {
    return {};
  }
}

// Each earned drill has its own key, so two tabs can save independently.
function readCompletedDrills() {
  const completed = { ...readProgress(LEGACY_PROGRESS_KEY), ...readProgress(PROGRESS_KEY) };
  try {
    for (const id of DRILL_ORDER) {
      if (localStorage.getItem(`${PROGRESS_KEY}:${id}`) === '1') completed[id] = true;
    }
  } catch {
    // Legacy records and in-memory practice still work when storage is restricted.
  }
  return completed;
}

function saveMastery(ids) {
  const unsaved = [];
  for (const id of ids) {
    try {
      localStorage.setItem(`${PROGRESS_KEY}:${id}`, '1');
    } catch {
      unsaved.push(id);
    }
  }
  return unsaved;
}

function currentProfile({ drill, mode }) {
  return getProfile(drill, drill === 'comparison' ? 'correct' : mode);
}

// The canvas advances this ref without notifying every store subscriber on
// every frame. A seek replaces it, so even repeated clicks before a paint
// operate on the latest exact playhead rather than the throttled display.
function seek(time, inspection = null) {
  return { clock: { current: Math.max(0, time) }, inspection };
}

export const useCoach = create((set, get) => ({
  drill: 'superman',
  mode: 'correct',
  playing: true,
  ...seek(0),
  reducedMotion: false,
  speed: 1,
  camera: 'quarter',
  ghost: false,
  guides: true,
  audio: false,
  guide: null,
  voice: null,
  speechRate: NARRATION_RATE,
  focus: false,
  highlight: null,
  activeCue: null,
  completed: {},
  unsavedDrills: [],
  showOnboarding: false,
  celebration: false,
  hudPhase: 'Streamline',
  hudSpl: null,
  hudTime: 0,
  hudDrag: IDLE_DRAG,
  hydrated: false,
  hydrate: () => {
    if (get().hydrated || typeof window === 'undefined') return;
    // Keep v2 as a recovery copy, and merge it with mastery earned since the
    // redesign. The old v1 records included drills that were merely opened.
    const completed = readCompletedDrills();
    let showOnboarding = true;
    let drill = 'superman';
    try {
      showOnboarding = window.localStorage.getItem(ONBOARD_KEY) !== '1';
      const savedDrill = window.localStorage.getItem(SESSION_KEY);
      if (DRILL_ORDER.includes(savedDrill)) drill = savedDrill;
    } catch {
      // Storage restrictions must not prevent practice in memory.
    }
    try {
      // Persist the merged snapshot without deleting the legacy recovery copy.
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(completed));
    } catch {
      // Storage restrictions must not prevent migrated progress being used.
    }
    set({
      hydrated: true,
      drill,
      completed,
      showOnboarding,
      voice: loadStoredVoice(),
      speechRate: loadSpeechRate(),
    });
  },
  setDrill: (id) => {
    if (!DRILL_ORDER.includes(id)) return;
    set({
      drill: id,
      ...seek(0),
      highlight: null,
      activeCue: null,
      camera: id === 'comparison' ? 'quarter' : get().camera,
    });
    try {
      localStorage.setItem(SESSION_KEY, id);
    } catch {
      // Practice remains available when the browser cannot save a session.
    }
  },
  setMode: (mode) => {
    const state = get();
    if (state.drill === 'comparison' || state.mode === mode) return;
    const profile = getProfile(state.drill, mode);
    const target = state.playing ? null : state.inspection;
    set({ mode, ...seek(target ? nextPhaseTime(profile, 0, target) : 0, target) });
  },
  setPlaying: (playing) => set({ playing, inspection: null }),
  setReducedMotion: (reducedMotion) =>
    set({ reducedMotion, ...(reducedMotion ? { playing: false } : {}) }),
  togglePlaying: () => get().setPlaying(!get().playing),
  restartPlayback: () => set(seek(0)),
  stepFrame: (direction) =>
    set((state) => ({
      ...seek(state.clock.current + Math.sign(direction) * FRAME_SECONDS),
      playing: false,
    })),
  jumpToPhase: (phase) =>
    set((state) => ({
      ...seek(nextPhaseTime(currentProfile(state), state.clock.current, phase), phase),
      playing: false,
    })),
  setSpeed: (speed) => set({ speed }),
  setCamera: (camera) => set({ camera }),
  setGhost: (ghost) => set({ ghost }),
  setGuides: (guides) => set({ guides }),
  setAudio: (audio) => set({ audio }),
  setSpeechRate: (speechRate) => {
    set({ speechRate });
    storeSpeechRate(speechRate);
  },
  setVoice: (voice) => {
    const next = voice || null;
    set({ voice: next });
    storeVoice(next);
  },
  setFocus: (focus) => set({ focus }),
  selectCue: (tag) =>
    set((state) => {
      if (state.activeCue === tag) return { activeCue: null, highlight: null, inspection: null };
      const selected = { activeCue: tag, highlight: tag.cue, camera: tag.view ?? state.camera };
      if (!tag.phase) return { ...selected, inspection: null };
      return {
        ...selected,
        ...seek(nextPhaseTime(currentProfile(state), state.clock.current, tag.phase), tag.phase),
        playing: false,
      };
    }),
  markComplete: (id) => {
    const key = id ?? get().drill;
    if (!DRILL_ORDER.includes(key)) return;
    const already = Boolean(get().completed[key]);
    const completed = { ...readCompletedDrills(), ...get().completed, [key]: true };
    // Retry earlier failures as well, without replacing another tab's progress.
    const unsavedDrills = saveMastery(new Set([...get().unsavedDrills, key]));
    const celebration = !already && !unsavedDrills.includes(key);
    set({ completed, unsavedDrills, celebration });
    if (celebration) {
      window.setTimeout(() => {
        if (useCoach.getState().celebration) {
          useCoach.setState({ celebration: false });
        }
      }, 2200);
    }
  },
  retryProgressSave: () => set({ unsavedDrills: saveMastery(get().unsavedDrills) }),
  closeOnboarding: () => {
    set({ showOnboarding: false });
    try {
      localStorage.setItem(ONBOARD_KEY, '1');
    } catch {
      /* ignore quota */
    }
  },
  setHud: (hudPhase, hudSpl, hudDrag, hudTime) => set({ hudPhase, hudSpl, hudDrag, hudTime }),
}));

export function currentDrill() {
  return DRILLS[useCoach.getState().drill];
}
