import { shotFor, tourSteps } from './kickTour';

// A single reusable media element keeps each camera move on the spoken
// timeline, including pauses and buffering. A failed clip gets a silent
// demonstration that waits for the learner before advancing.
export function createKickPlayer(store) {
  let media, frame, timeout;
  let run = 0;
  let playAttempt = 0;
  let shot;
  let elapsed = 0;
  let lastTick = 0;
  let advanced = false;
  let muted = false;
  let reduced = false;
  let choice = null;
  let failures = 0;
  const current = () => store.getState().guide;
  const publish = (patch) => store.setState({ guide: { ...current(), ...patch } });
  function stopMedia() {
    ++playAttempt;
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    if (!media) return;
    media.onended = media.onerror = media.onplaying = media.onwaiting = null;
    media.pause();
  }

  function sample(seconds, duration) {
    const { clock } = current();
    elapsed = Math.min(seconds, duration);
    clock.current = reduced ? shot.stillTime : shot.timeAt(elapsed, duration);
    clock.progress = elapsed / duration;
  }
  function tick() {
    const guide = current();
    if (!guide || guide.paused) return;
    if (guide.silent) {
      const now = performance.now();
      sample(elapsed + (now - lastTick) / 1000, shot.estimatedSeconds);
      lastTick = now;
      if (elapsed >= shot.estimatedSeconds) return done();
    } else if (Number.isFinite(media.duration) && media.duration > 0) {
      sample(media.currentTime, media.duration);
    }
    frame = requestAnimationFrame(tick);
  }
  function done() {
    const guide = current();
    if (!guide || guide.paused) return;
    const duration = guide.silent ? shot.estimatedSeconds : media.duration || shot.estimatedSeconds;
    sample(duration, duration);
    if (shot.chapter === 3 || guide.silent) {
      stopMedia();
      publish({ paused: true, ended: true });
    } else {
      next();
    }
  }

  function fallback() {
    if (!current() || current().paused || current().silent) return;
    stopMedia();
    publish({ silent: true });
    elapsed = 0;
    lastTick = performance.now();
    tick();
  }
  function play() {
    if (current().silent) {
      lastTick = performance.now();
      tick();
      return;
    }
    const attempt = ++playAttempt;
    const valid = () => attempt === playAttempt && current() && !current().paused;
    const failed = () => {
      if (valid()) fallback();
    };
    const watchdog = () => {
      if (!valid()) return;
      clearTimeout(timeout);
      timeout = setTimeout(failed, 9000);
    };
    media.onerror = failed;
    media.onended = () => {
      if (valid()) done();
    };
    media.onwaiting = watchdog;
    media.onplaying = () => {
      if (valid()) clearTimeout(timeout);
    };
    watchdog();
    try {
      media.play()?.catch(failed);
    } catch {
      failed();
    }
    if (valid()) tick();
  }
  function open(id) {
    stopMedia();
    shot = shotFor(id);
    elapsed = 0;
    const clock = {
      current: reduced ? shot.stillTime : shot.timeAt(0, shot.estimatedSeconds),
      progress: 0,
    };
    store.setState({
      audio: false,
      guide: {
        ...shot,
        clock,
        advanced,
        choice,
        failures,
        muted,
        reduced,
        paused: false,
        ended: false,
        silent: false,
        run: ++run,
      },
    });
    try {
      media ??= new Audio();
      media.src = import.meta.env.BASE_URL + 'audio/two-beat/' + shot.clip + '.mp3';
      media.muted = muted;
    } catch {
      fallback();
      return;
    }
    play();
  }
  function start(detailed = false) {
    if (store.getState().drill !== 'twoBeatKick') return;
    advanced = detailed;
    reduced = store.getState().reducedMotion;
    muted = false;
    jump('intro');
  }
  function jump(id) {
    if (!['intro', 'pair', 'compare', 'predictRight'].includes(id)) return;
    choice = null;
    failures = 0;
    open(id);
  }
  function next() {
    if (shot.chapter === 3) return;
    const ids = tourSteps(advanced);
    open(ids[ids.indexOf(shot.id) + 1]);
  }
  function previous() {
    if (shot.chapter === 3) {
      choice = null;
      open('unmarked');
      return;
    }
    const ids = tourSteps(advanced);
    open(ids[Math.max(0, ids.indexOf(shot.id) - 1)]);
  }
  function answer(foot) {
    if (!shot.question || !['left', 'right'].includes(foot)) return;
    const right = shot.id === 'predictRight';
    choice = foot === (right ? 'left' : 'right') ? 'correct' : 'retry';
    if (choice === 'retry') failures++;
    open(right ? 'revealRight' : 'revealLeft');
  }
  function proceed() {
    if (!shot.reveal) return;
    const first = shot.id === 'revealRight';
    const retry = choice === 'retry';
    choice = null;
    open(retry ? (first ? 'predictRight' : 'predictLeft') : first ? 'predictLeft' : 'complete');
  }
  function pause() {
    if (!current() || current().paused) return;
    stopMedia();
    publish({ paused: true });
  }
  function toggle() {
    if (!current()) return;
    if (current().ended) return open(shot.id);
    if (!current().paused) return pause();
    publish({ paused: false });
    play();
  }
  function exit() {
    if (!current()) return;
    stopMedia();
    media?.removeAttribute('src');
    media?.load();
    media = null;
    shot = null;
    store.setState({ guide: null });
  }
  function setMotion(enabled) {
    reduced = !enabled;
    publish({ reduced });
    const seconds =
      !current().silent && Number.isFinite(media.duration) && media.duration > 0
        ? media.duration
        : shot.estimatedSeconds;
    sample(elapsed, seconds);
  }
  function setMuted() {
    muted = !muted;
    if (media) media.muted = muted;
    publish({ muted });
  }
  return {
    start,
    jump,
    next,
    previous,
    answer,
    proceed,
    pause,
    toggle,
    exit,
    setMotion,
    setMuted,
    replay: () => open(shot.id),
  };
}
