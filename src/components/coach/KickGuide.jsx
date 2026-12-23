import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import { chapters, tourSteps } from '../../lib/kickTour';
import { LaneView } from './LaneView';
import '../../styles/kick.css';

const views = {
  side: 'Side',
  quarter: 'Three-quarter',
  overhead: 'Overhead',
  under: 'Underwater',
  hand: 'Hand close-up',
  foot: 'Foot close-up',
};

export function KickLaunch({ player, advanced, setAdvanced }) {
  return (
    <div className="kick-launch">
      <div>
        <p>
          <AudioLines size={18} aria-hidden /> Guided lesson
        </p>
        <small>{advanced ? '3 min 22 sec' : '2 min 56 sec'} · AI narration</small>
      </div>
      <select
        aria-label="Lesson level"
        value={advanced ? 'advanced' : 'fundamentals'}
        onChange={(event) => setAdvanced(event.target.value === 'advanced')}
      >
        <option value="fundamentals">Fundamentals</option>
        <option value="advanced">Advanced</option>
      </select>
      <button id="start-kick" className="kick-action" onClick={() => player.start(advanced)}>
        <Play size={16} fill="currentColor" aria-hidden /> Start guided lesson
      </button>
    </div>
  );
}

function StepProgress({ clock, paused }) {
  const bar = useRef(null);
  useEffect(() => {
    let frame;
    const draw = () => {
      bar.current.style.transform = 'scaleX(' + clock.progress + ')';
      if (!paused) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [clock, paused]);
  return (
    <div className="kick-progress" aria-hidden>
      <span ref={bar} />
    </div>
  );
}

function Transport({ guide, player }) {
  const toggleName = guide.ended ? 'Play again' : guide.paused ? 'Resume lesson' : 'Pause lesson';
  const muteName = guide.muted ? 'Unmute narration' : 'Mute narration';
  return (
    <>
      <StepProgress clock={guide.clock} paused={guide.paused} />
      <div className="kick-controls" role="group" aria-label="Guided playback">
        <button
          aria-label="Previous step"
          title="Previous step"
          disabled={guide.id === 'intro'}
          onClick={player.previous}
        >
          <ChevronLeft />
        </button>
        <button
          className="kick-play"
          aria-label={toggleName}
          title={toggleName}
          onClick={player.toggle}
        >
          {guide.paused ? (
            <Play size={19} fill="currentColor" />
          ) : (
            <Pause size={19} fill="currentColor" />
          )}
        </button>
        <button
          aria-label="Next step"
          title="Next step"
          disabled={guide.chapter === 3}
          onClick={player.next}
        >
          <ChevronRight />
        </button>
        <button aria-label="Replay step" title="Replay step" onClick={player.replay}>
          <RotateCcw size={19} />
        </button>
        <button
          aria-label={muteName}
          title={muteName}
          disabled={guide.silent}
          onClick={player.setMuted}
        >
          {guide.muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
        <label>
          <input
            type="checkbox"
            checked={guide.reduced}
            onChange={() => player.setMotion(guide.reduced)}
          />
          Still frames
        </label>
      </div>
    </>
  );
}

function LessonNotes({ guide, player }) {
  const { id, question, reveal, choice, advanced } = guide;
  const complete = id === 'complete';
  const steps = tourSteps(advanced);
  const questionNumber = id.endsWith('Right') ? 1 : 2;
  const retry = choice === 'retry';
  return (
    <section className="kick-notes" aria-label="Lesson transcript">
      <div aria-live="polite" aria-atomic="true">
        <p className="kick-index">
          {complete
            ? '2 of 2 answered correctly'
            : question || reveal
              ? 'Question ' + questionNumber + ' of 2'
              : 'Step ' + (steps.indexOf(id) + 1) + ' of ' + steps.indexOf('predictRight')}
        </p>
        {reveal && (
          <p className={retry ? 'kick-retry' : 'kick-success'}>
            {retry ? (
              'Watch the other foot'
            ) : (
              <>
                <Check size={18} aria-hidden /> Correct
              </>
            )}
          </p>
        )}
        <h2>{guide.title}</h2>
        <p className="kick-transcript">{guide.text}</p>
      </div>
      {question && (
        <div className="kick-answers" role="group" aria-label="Choose a foot">
          <button onClick={() => player.answer('left')}>Left foot</button>
          <button onClick={() => player.answer('right')}>Right foot</button>
        </div>
      )}
      {reveal && (
        <button className="kick-action" onClick={player.proceed}>
          {retry ? 'Try again' : questionNumber === 1 ? 'Next question' : 'Finish lesson'}
          <ArrowRight size={18} aria-hidden />
        </button>
      )}
      {complete && (
        <div>
          <p className="kick-summary">
            You recognized both pairings{guide.failures ? ' after a retry' : ''}. Mark the drill
            mastered separately when you can do it in the water.
          </p>
          <button className="kick-action" onClick={() => player.jump('predictRight')}>
            Repeat challenge
          </button>
        </div>
      )}
      {guide.silent && (
        <p role="status" className="kick-summary">
          Audio unavailable. Follow the text and advance manually. Replay this step to retry the
          recording.
        </p>
      )}
    </section>
  );
}

function leave(player) {
  player.exit();
  requestAnimationFrame(() => document.getElementById('start-kick')?.focus());
}

export function KickGuide({ guide, player }) {
  const heading = useRef(null);
  useEffect(() => {
    heading.current.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    const hidden = () => {
      if (document.hidden) player.pause();
    };
    const key = (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Escape') leave(player);
      if (event.code !== 'Space' || event.target.closest?.('button, input')) return;
      event.preventDefault();
      if (!event.repeat) player.toggle();
    };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', player.pause);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', player.pause);
      window.removeEventListener('keydown', key);
    };
  }, [player]);

  return (
    <main
      className="coach-app kick-guide min-h-dvh"
      data-testid="kick-guide"
      data-scene={guide.id}
      data-view={guide.view}
      data-highlight={guide.highlight ?? ''}
    >
      <div className="kick-shell">
        <header className="kick-header">
          <span className="brand-icon">
            <Waves aria-hidden />
          </span>
          <div>
            <p className="kick-meta">
              {guide.advanced ? 'Advanced' : 'Fundamentals'} · AI narration
            </p>
            <h1 ref={heading} tabIndex={-1}>
              Two-Beat Kick
            </h1>
          </div>
          <button onClick={() => leave(player)}>
            <X size={17} aria-hidden /> Exit lesson
          </button>
        </header>
        <nav className="kick-chapters" aria-label="Lesson chapters">
          {chapters.map(({ title, steps }, index) => (
            <button
              key={title}
              aria-current={index === guide.chapter ? 'step' : undefined}
              onClick={() => player.jump(steps[0])}
            >
              <span aria-hidden>0{index + 1}</span>
              {title}
            </button>
          ))}
        </nav>
        <div className="kick-layout">
          <section aria-label="Guided swimming demonstration">
            <div className="lane-stage kick-stage">
              <LaneView />
              {guide.paired ? (
                <>
                  <span className="kick-view">Efficient</span>
                  <span className="kick-view kick-error">Common error</span>
                </>
              ) : (
                <span className="kick-view">
                  {views[guide.view]}
                  {guide.question
                    ? ' · Freeze frame'
                    : !guide.reduced && guide.id === 'pair'
                      ? ' · ¼ speed'
                      : ''}
                </span>
              )}
            </div>
            <Transport guide={guide} player={player} />
          </section>
          <LessonNotes guide={guide} player={player} />
        </div>
      </div>
    </main>
  );
}
