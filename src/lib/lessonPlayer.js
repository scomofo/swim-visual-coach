import { DRILLS } from '../data/drills';
import { explanations } from '../data/lessons';
import { coachingLine, drillText } from './coaching';
import { createSpeaker } from './narration';

export function lessonScript({ drill, mode }) {
  return [drillText(DRILLS[drill], mode), ...explanations[drill]];
}

// The store subscription runs during the user's gesture. Animation ticks
// never enqueue speech. The only automatic advance comes from a real end event.
export function createLessonPlayer(store, render) {
  let format = 'lesson';
  let section = 0;
  let aside = false;
  let status = 'idle';
  let gap;
  const speaker = createSpeaker((next) => {
    if (next === 'idle' && inLesson() && section + 1 < lines().length) {
      // Leave a short listening break. It is cancellable, just like speech.
      gap = setTimeout(() => goTo(section + 1), 750);
      publish('between');
    } else {
      publish(next);
    }
  });

  const lines = () => lessonScript(store.getState());
  const inLesson = () => format === 'lesson' && !aside;
  const active = () => ['speaking', 'pending', 'between'].includes(status);
  function publish(next) {
    status = next;
    render({ status, format, section, aside });
  }
  function stop() {
    clearTimeout(gap);
    speaker.stop();
  }
  function play() {
    clearTimeout(gap);
    const state = store.getState();
    if (!state.audio) return;
    speaker.play(inLesson() ? lines()[section] : coachingLine(state), state);
  }
  function pause() {
    if (!active()) return;
    stop();
    publish('paused');
  }
  function goTo(index) {
    if (index < 0 || index >= lines().length) return;
    aside = false;
    section = index;
    // The last section demonstrates the target stroke after inspecting the error.
    const state = store.getState();
    if (inLesson() && state.audio && state.drill === 'twoBeatKick' && section === 4) {
      state.setMode('correct');
    }
    play();
  }
  function setFormat(value) {
    if (format === value) return;
    format = value;
    goTo(0);
  }
  function changed(state, prev) {
    if (!state.audio) {
      if (prev.audio) {
        stop();
        publish('idle');
      }
      return;
    }
    if (!prev.audio || state.drill !== prev.drill) {
      goTo(0);
    } else if (state.mode !== prev.mode) {
      // Switching forms is part of the comparison exercise. Only the
      // opening line and the short cues change between the two forms.
      if ((!inLesson() || section === 0) && status !== 'paused') play();
    } else if (
      state.activeCue !== prev.activeCue ||
      (state.inspection && state.clock !== prev.clock)
    ) {
      // Keep the lesson bookmark while the swimmer inspects a stroke.
      aside = format === 'lesson' && Boolean(state.activeCue || state.inspection);
      play();
    } else if (state.voice !== prev.voice || state.speechRate !== prev.speechRate) {
      if (status !== 'paused') play();
    } else if ((aside || format === 'cue') && prev.inspection && !state.inspection) {
      // A side-specific instruction no longer describes a moving swimmer.
      stop();
      publish('idle');
    }
  }
  function mount() {
    const unsubscribe = store.subscribe(changed);
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', pause);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', pause);
      stop();
    };
  }
  return { mount, pause, play, goTo, setFormat };
}
