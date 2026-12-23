import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRILLS, DRILL_ORDER } from '../data/drills';
import { sectionTitles } from '../data/lessons';
import { useCoach } from '../store/coach';
import { createLessonPlayer, lessonScript } from './lessonPlayer';
import { loadSpeechRate, NARRATION_RATE } from './narration';

const state = useCoach.getState;
let synth;
let player;
let snapshot;
let dispose;
const last = () => synth.speak.mock.calls.at(-1)[0];
function finish() {
  last().onend();
  vi.advanceTimersByTime(800);
}

beforeEach(() => {
  vi.useFakeTimers();
  synth = { speak: vi.fn((u) => u.onstart()), cancel: vi.fn(), getVoices: () => [] };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(text) {
        this.text = text;
      }
    },
  );
  player = createLessonPlayer(useCoach, (s) => {
    snapshot = s;
  });
  dispose = player.mount();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('spoken curriculum', () => {
  it.each(DRILL_ORDER)(
    'plays the full explanation for %s once and leaves progress alone',
    (drill) => {
      state().setDrill(drill);
      const script = lessonScript(state());
      expect(script.length).toBe(5);
      expect(script.length).toBe(sectionTitles.length);
      expect(new Set(script).size).toBe(script.length);
      expect(script.join(' ').split(/\s+/).length).toBeGreaterThan(95);
      expect(script[0]).toEqual(DRILLS[drill].narration);
      state().setAudio(true);
      for (const [section, line] of script.entries()) {
        expect(snapshot).toMatchObject({ section, status: 'speaking', format: 'lesson' });
        expect(last().text).toBe(line);
        expect(last().lang).toBe('en');
        finish();
      }
      vi.runAllTimers();
      expect(snapshot.status).toBe('idle');
      expect(synth.speak).toHaveBeenCalledTimes(5);
      expect(state().drill).toBe(drill);
      expect(state().completed).toEqual({});
    },
  );

  it('provides a distinct spoken observation for every common error and focal point', () => {
    for (const drill of DRILL_ORDER.filter((id) => id !== 'comparison')) {
      const lesson = DRILLS[drill];
      expect(lesson.errorNarration).toBeTruthy();
      expect(lessonScript({ drill, mode: 'error' })[0]).toBe(lesson.errorNarration);
      for (const tag of lesson.tags) {
        expect(tag.errorTip).toBeTruthy();
        expect(tag.errorTip).not.toBe(tag.tip);
      }
    }
  });

  it('keeps the current section during a comparison, cue, and return to the lesson', () => {
    state().setAudio(true);
    player.goTo(3);
    const original = last();
    state().setMode('error');
    expect(last()).toBe(original);
    const tag = DRILLS.superman.tags[1];
    state().selectCue(tag);
    expect(snapshot.aside).toBe(true);
    expect(last().text).toBe(tag.errorTip);
    original.onend();
    original.onerror();
    finish();
    expect(snapshot).toMatchObject({ status: 'idle', section: 3, aside: true });
    player.goTo(snapshot.section);
    expect(last().text).toBe(original.text);
    finish();
    expect(snapshot.section).toBe(4);
  });

  it('returns to efficient form after the two-beat comparison without repeating speech', () => {
    state().setDrill('twoBeatKick');
    state().setAudio(true);
    player.goTo(3);
    state().setMode('error');
    expect(state().mode).toBe('error');
    finish();
    expect(state().mode).toBe('correct');
    expect(last().text).toBe(lessonScript(state())[4]);
    expect(synth.speak).toHaveBeenCalledTimes(3);
  });

  it('uses the actual paused side on jumps without narrating frame ticks or camera changes', () => {
    state().setDrill('twoBeatKick');
    state().setAudio(true);
    state().selectCue(DRILLS.twoBeatKick.tags[0]);
    expect(last().text).toBe('Left hand in. Right foot down.');
    state().jumpToPhase('Entry');
    expect(last().text).toBe('Right hand in. Left foot down.');
    state().jumpToPhase('Catch');
    expect(last().text).toMatch(/right hand starts the catch/i);
    state().stepFrame(1);
    state().setCamera('side');
    state().setPlaying(true);
    state().setHud('Right catch', 2, state().hudDrag, 18);
    expect(synth.speak).toHaveBeenCalledTimes(4);
    expect(snapshot.status).toBe('idle');
  });

  it('never advances through a mute, hidden page, pause, or unmount', () => {
    state().setAudio(true);
    last().onend();
    player.pause();
    vi.advanceTimersByTime(1500);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(snapshot.status).toBe('paused');
    state().setSpeechRate(0.72);
    expect(loadSpeechRate()).toBe(0.72);
    expect(state().speed).toBe(1);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    player.play();
    expect(last().rate).toBe(0.72);
    window.dispatchEvent(new Event('pagehide'));
    expect(snapshot.status).toBe('paused');
    player.play();
    last().onend();
    state().setAudio(false);
    vi.runAllTimers();
    expect(synth.speak).toHaveBeenCalledTimes(3);
    state().setAudio(true);
    last().onend();
    dispose();
    vi.runAllTimers();
    expect(synth.speak).toHaveBeenCalledTimes(4);
  });

  it('prevents both interrupted and queued speech from carrying over to a new lesson', () => {
    state().setAudio(true);
    const first = last();
    state().setDrill('flutter');
    first.onerror();
    first.onend();
    expect(snapshot.status).toBe('speaking');
    last().onend();
    state().setDrill('sweetSpot');
    vi.advanceTimersByTime(1500);
    expect(synth.speak).toHaveBeenCalledTimes(3);
    expect(last().text).toBe(DRILLS.sweetSpot.narration);
  });

  it('keeps quick cues short and never auto-advances them', () => {
    state().setAudio(true);
    player.setFormat('cue');
    finish();
    expect(synth.speak).toHaveBeenCalledTimes(2);
    state().setDrill('breathing');
    state().selectCue(DRILLS.breathing.tags[0]);
    expect(last().text).toBe(DRILLS.breathing.tags[0].tip);
    state().setMode('error');
    expect(last().text).toBe(DRILLS.breathing.tags[0].errorTip);
    finish();
    expect(synth.speak).toHaveBeenCalledTimes(5);
    player.setFormat('lesson');
    finish();
    expect(snapshot.section).toBe(1);
  });

  it('handles denied, silent and stalled engines, and only advances after a successful replay', () => {
    synth.speak.mockImplementationOnce(() => {
      throw new Error('unavailable');
    });
    state().setAudio(true);
    expect(snapshot.status).toBe('failed');
    synth.speak.mockImplementationOnce(() => {});
    player.play();
    const stalled = last();
    vi.advanceTimersByTime(8500);
    expect(snapshot.status).toBe('failed');
    stalled.onstart();
    stalled.onend();
    expect(snapshot.status).toBe('failed');
    player.play();
    last().onerror();
    expect(snapshot.status).toBe('failed');
    player.play();
    vi.advanceTimersByTime(60000);
    expect(snapshot).toMatchObject({ status: 'failed', section: 0 });
    player.play();
    finish();
    expect(snapshot.section).toBe(1);
  });

  it('rejects unsupported saved rates', () => {
    localStorage.setItem('swim-visual-coach-rate-v1', '100');
    expect(loadSpeechRate()).toBe(NARRATION_RATE);
  });
});
