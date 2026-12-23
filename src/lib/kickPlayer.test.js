import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKickPlayer } from './kickPlayer';
import { shotFor } from './kickTour';
import { evaluatePose } from './swim/pose';
import { getProfile } from './swim/profiles';

const profile = getProfile('twoBeatKick', 'correct');

describe('two-beat shot timing', () => {
  // Seconds into the spoken clip, independent of the swimmer's clock.
  it.each([
    ['hand', 8.8, 'right'],
    ['foot', 5.5, 'right'],
    ['pair', 5.1, 'right'],
    ['roll', 5, 'right'],
    ['mirror', 5.1, 'left'],
    ['reset', 5.7, 'left'],
    ['precision', 10.8, 'right'],
    ['balance', 8.3, 'left'],
    ['revealRight', 3.75, 'right'],
    ['revealLeft', 3.7, 'left'],
  ])('aligns %s with hand entry and the opposite downbeat', (id, cue, hand) => {
    const shot = shotFor(id);
    const time = shot.timeAt(cue, shot.estimatedSeconds);
    const pose = evaluatePose(profile, time);
    const foot = hand === 'right' ? 'left' : 'right';
    expect(pose[hand + 'Entry']).toBe(true);
    expect(pose[foot + 'Leg'].knee).toBeCloseTo(profile.kickKnee, 6);
    expect(pose[hand + 'Leg'].knee).toBe(0);
    expect(shot.stillTime).toBeCloseTo(time);
  });

  it.each(['intro', 'count', 'unmarked'])('shows both entries exactly once in %s', (id) => {
    const shot = shotFor(id);
    const entries = [];
    let previous;
    for (let frame = 0; frame <= 360; frame++) {
      const pose = evaluatePose(profile, shot.timeAt(frame / 30, 12));
      const hand = pose.leftEntry ? 'left' : pose.rightEntry ? 'right' : null;
      if (hand && hand !== previous) entries.push(hand);
      previous = hand;
    }
    expect(entries).toEqual(['left', 'right']);
  });
});

describe('two-beat player', () => {
  let player, state, media;
  const guide = () => state.guide;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'Audio',
      class {
        constructor() {
          media = this;
        }
        set src(value) {
          this.path = value;
          this.currentTime = 0;
        }
        duration = 12;
        play = vi.fn(() => this.onplaying());
        pause = vi.fn();
        removeAttribute = vi.fn();
        load = vi.fn();
      },
    );
    state = { drill: 'twoBeatKick', reducedMotion: false, audio: true, completed: {} };
    player = createKickPlayer({
      getState: () => state,
      setState: (patch) => Object.assign(state, patch),
    });
  });
  afterEach(() => {
    player.exit();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([false, true])('advances on clip end until the challenge (advanced %s)', (advanced) => {
    player.start(advanced);
    expect(state.audio).toBe(false);
    const first = media;
    const steps = [
      'intro',
      'hand',
      'foot',
      'pair',
      'roll',
      'mirror',
      'count',
      'compare',
      'gap',
      'reset',
      ...(advanced ? ['precision', 'balance'] : []),
      'unmarked',
    ];
    for (const id of steps) {
      expect(guide()).toMatchObject({ id, advanced, paused: false, silent: false });
      expect(guide().paired).toBe(['compare', 'gap'].includes(id));
      expect(media).toBe(first);
      expect(media.path).toBe(import.meta.env.BASE_URL + 'audio/two-beat/' + id + '.mp3');
      media.onended();
    }
    media.onended();
    player.next();
    expect(guide()).toMatchObject({ id: 'predictRight', paused: true, ended: true });
    player.previous();
    expect(guide().id).toBe('unmarked');
    player.previous();
    expect(guide().id).toBe(advanced ? 'balance' : 'reset');
  });

  it('tracks media time, holds through a buffer or pause, and ignores stale events', () => {
    player.start();
    const { clock } = guide();
    const stale = media.onended;
    media.currentTime = 3;
    vi.advanceTimersToNextFrame();
    expect(clock.progress).toBe(0.25);
    const pose = clock.current;
    media.onwaiting();
    vi.advanceTimersByTime(3000);
    expect(clock.current).toBe(pose);
    player.pause();
    expect(media.pause).toHaveBeenCalled();
    vi.advanceTimersByTime(10000);
    expect(guide()).toMatchObject({ paused: true, silent: false });
    player.toggle();
    stale();
    media.currentTime = 6;
    vi.advanceTimersToNextFrame();
    expect(guide().id).toBe('intro');
    expect(clock.progress).toBe(0.5);
    expect(clock.current).toBeGreaterThan(pose);
    player.replay();
    expect(guide().clock.progress).toBe(0);
    expect(media.currentTime).toBe(0);
  });

  it('supports still poses and muted narration independently of clip progress', () => {
    state.reducedMotion = true;
    player.start();
    player.setMuted();
    player.jump('pair');
    expect(media.muted).toBe(true);
    media.currentTime = 3;
    vi.advanceTimersToNextFrame();
    const { clock, stillTime } = guide();
    expect(clock).toEqual({ progress: 0.25, current: stillTime });
    player.setMotion(true);
    expect(clock.current).toBeLessThan(stillTime);
    player.setMuted();
    expect(media.muted).toBe(false);
    player.setMotion(false);
    expect(clock.current).toBe(stillTime);
  });

  it('runs a silent demonstration after a stall and waits for an explicit replay', () => {
    player.start();
    media.onwaiting();
    vi.advanceTimersByTime(8000);
    media.onplaying();
    vi.advanceTimersByTime(2000);
    expect(guide().silent).toBe(false);
    media.onwaiting();
    vi.advanceTimersByTime(10000);
    expect(guide().silent).toBe(true);
    player.pause();
    const { progress } = guide().clock;
    expect(progress).toBeGreaterThan(0);
    vi.advanceTimersByTime(30000);
    expect(guide().clock.progress).toBe(progress);
    player.toggle();
    vi.advanceTimersByTime(30000);
    expect(guide()).toMatchObject({
      id: 'intro',
      ended: true,
      paused: true,
      clock: { progress: 1 },
    });
    player.toggle();
    expect(guide()).toMatchObject({ id: 'intro', silent: false, paused: false, ended: false });
  });

  it('recovers from missing audio and ignores a delayed play rejection after a jump', async () => {
    player.start();
    media.onerror();
    expect(guide().silent).toBe(true);
    media.play.mockRejectedValueOnce(new Error('blocked'));
    player.replay();
    player.jump('compare');
    await Promise.resolve();
    expect(guide()).toMatchObject({ id: 'compare', silent: false });
    media.play.mockRejectedValueOnce(new Error('blocked'));
    player.next();
    await Promise.resolve();
    expect(guide()).toMatchObject({ id: 'gap', silent: true });
  });

  it('keeps manual navigation available when the browser lacks Audio', () => {
    vi.stubGlobal('Audio', undefined);
    player.start();
    player.next();
    player.setMotion(false);
    expect(guide()).toMatchObject({ id: 'hand', silent: true, reduced: true });
    expect(guide().clock.current).toBe(guide().stillTime);
    player.previous();
    expect(guide()).toMatchObject({ id: 'intro', silent: true });
  });

  it('holds each prediction without hints and makes the learner retry the missed side', () => {
    player.start();
    player.jump('predictRight');
    for (const [side, foot] of [
      ['Right', 'left'],
      ['Left', 'right'],
    ]) {
      const hand = side.toLowerCase();
      const question = 'predict' + side;
      expect(guide()).toMatchObject({ id: question, highlight: null, trails: false, choice: null });
      const before = guide().clock.current;
      media.onended();
      expect(guide().clock.current).toBe(before);
      const pose = evaluatePose(profile, before);
      expect(pose[hand + 'Entry']).toBe(false);
      expect(pose[foot + 'Leg'].knee).toBe(0);
      player.answer(hand); // The same-side foot is the incorrect answer.
      expect(guide()).toMatchObject({
        id: 'reveal' + side,
        choice: 'retry',
        highlight: hand + 'Timing',
      });
      media.onended();
      expect(guide().paused).toBe(true);
      player.proceed();
      expect(guide()).toMatchObject({ id: question, choice: null, highlight: null });
      player.answer(foot);
      expect(guide().choice).toBe('correct');
      player.proceed();
    }
    media.onended();
    expect(guide()).toMatchObject({ id: 'complete', failures: 2, ended: true });
    expect(state.completed).toEqual({});
    player.jump('intro');
    expect(guide()).toMatchObject({ choice: null, failures: 0 });
  });

  it('releases the clip, animation and watchdog on exit, even with late events', () => {
    player.start();
    const { onended, onerror } = media;
    media.onwaiting();
    player.exit();
    onended();
    onerror();
    expect(vi.getTimerCount()).toBe(0);
    expect(media.pause).toHaveBeenCalled();
    expect(media.removeAttribute).toHaveBeenCalledWith('src');
    expect(media.load).toHaveBeenCalledOnce();
    expect(state).toMatchObject({ guide: null, drill: 'twoBeatKick', completed: {} });
  });
});
