import { create } from 'zustand';
import { DRILLS, DRILL_ORDER } from '../data/drills';
import { IDLE_DRAG } from '../lib/swim/drag';
import { loadStoredVoice, storeVoice } from '../lib/narration';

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

export const useCoach = create((set, get) => ({
  drill: 'superman',
  mode: 'correct',
  playing: true,
  playbackRevision: 0,
  reducedMotion: false,
  speed: 1,
  camera: 'quarter',
  ghost: false,
  guides: true,
  audio: false,
  voice: null,
  focus: false,
  highlight: null,
  completed: {},
  showOnboarding: false,
  celebration: false,
  hudPhase: 'Streamline',
  hudSpl: 0,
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
    });
  },
  setDrill: (id) => {
    if (!DRILL_ORDER.includes(id)) return;
    set({
      drill: id,
      highlight: null,
      camera: id === 'comparison' ? 'quarter' : get().camera,
    });
    try { localStorage.setItem(SESSION_KEY, id); } catch {
      // Practice remains available when the browser cannot save a session.
    }
  },
  setMode: (mode) => set({ mode }),
  setPlaying: (playing) => set({ playing }),
  setReducedMotion: (reducedMotion) =>
    set({ reducedMotion, ...(reducedMotion ? { playing: false } : {}) }),
  togglePlaying: () => set({ playing: !get().playing }),
  restartPlayback: () => set({ playbackRevision: get().playbackRevision + 1 }),
  setSpeed: (speed) => set({ speed }),
  setCamera: (camera) => set({ camera }),
  setGhost: (ghost) => set({ ghost }),
  setGuides: (guides) => set({ guides }),
  setAudio: (audio) => set({ audio }),
  setVoice: (voice) => {
    const next = voice || null;
    set({ voice: next });
    storeVoice(next);
  },
  setFocus: (focus) => set({ focus }),
  setHighlight: (cue) => set({ highlight: cue }),
  markComplete: (id) => {
    const key = id ?? get().drill;
    if (!DRILL_ORDER.includes(key)) return;
    const already = Boolean(get().completed[key]);
    const completed = { ...readCompletedDrills(), ...get().completed, [key]: true };
    set({ completed, celebration: !already });
    try {
      localStorage.setItem(`${PROGRESS_KEY}:${key}`, '1');
    } catch {
      /* ignore quota */
    }
    if (!already) {
      window.setTimeout(() => {
        if (useCoach.getState().celebration) {
          useCoach.setState({ celebration: false });
        }
      }, 2200);
    }
  },
  closeOnboarding: () => {
    set({ showOnboarding: false });
    try {
      localStorage.setItem(ONBOARD_KEY, '1');
    } catch {
      /* ignore quota */
    }
  },
  setHud: (hudPhase, hudSpl, hudDrag) => set({ hudPhase, hudSpl, hudDrag }),
}));

export function currentDrill() {
  return DRILLS[useCoach.getState().drill];
}
