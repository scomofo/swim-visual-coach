import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { sectionTitles } from '../../data/lessons';
import { coachingLine } from '../../lib/coaching';
import { createLessonPlayer, lessonScript } from '../../lib/lessonPlayer';
import { hasSpeech, SPEECH_RATES } from '../../lib/narration';
import { useCoach } from '../../store/coach';
import { VoicePicker } from './VoicePicker';

export function NarrationPanel() {
  const audio = useCoach((s) => s.audio);
  const rate = useCoach((s) => s.speechRate);
  const setRate = useCoach((s) => s.setSpeechRate);
  const drill = useCoach((s) => s.drill);
  const mode = useCoach((s) => s.mode);
  const cue = useCoach((s) => (s.audio ? coachingLine(s) : ''));
  const [state, setState] = useState({
    format: 'lesson',
    section: 0,
    status: 'idle',
    aside: false,
  });
  const [player] = useState(() => createLessonPlayer(useCoach, setState));
  useEffect(() => player.mount(), [player]);
  if (!audio) return null;

  const { format, section, status, aside } = state;
  const lines = lessonScript({ drill, mode });
  const full = format === 'lesson';
  const inLesson = full && !aside;
  const available = hasSpeech();
  const speaking = ['pending', 'speaking', 'between'].includes(status);
  const paused = status === 'paused';
  const end = section === lines.length - 1;
  const completed = inLesson && end && status === 'idle';

  return (
    <section className="voice-row" aria-label="Narration">
      <div className="narration-toolbar">
        <div className="segmented-control" role="group" aria-label="Narration length">
          {['lesson', 'cue'].map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={format === value}
              className={'control-chip' + (format === value ? ' is-active' : '')}
              onClick={() => player.setFormat(value)}
            >
              {value === 'lesson' ? 'Full lesson' : 'Quick cue'}
            </button>
          ))}
        </div>
        {available && (
          <>
            <VoicePicker />
            <label className="speech-option">
              Pace
              <select
                aria-label="Narration pace"
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
              >
                {SPEECH_RATES.map(({ rate, label }) => (
                  <option value={rate} key={rate}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      <div className="narration-copy">
        <div className="narration-heading">
          <span className="eyebrow">{inLesson ? sectionTitles[section] : 'Coaching cue'}</span>
          {inLesson && (
            <span>
              {section + 1} of {lines.length}
            </span>
          )}
          {speaking && <span className="status-dot" aria-hidden="true" />}
        </div>
        <p>{inLesson ? lines[section] : cue}</p>
      </div>
      {!available ? (
        <p role="status">This browser has no speech player. You can still read each section.</p>
      ) : status === 'failed' ? (
        <p role="alert">Audio couldn’t play. Read along or select Replay to try again.</p>
      ) : null}
      <div className="speech-controls">
        {inLesson && (
          <button
            type="button"
            aria-label="Previous section"
            disabled={!section}
            onClick={() => player.goTo(section - 1)}
          >
            <ChevronLeft aria-hidden="true" /> Back
          </button>
        )}
        {available && (
          <>
            {(speaking || paused) && (
              <button
                type="button"
                className="speech-action"
                aria-label={paused ? 'Resume narration' : 'Pause narration'}
                title="Resume starts at the beginning of this section"
                onClick={paused ? player.play : player.pause}
              >
                {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
                {paused ? 'Resume' : 'Pause'}
              </button>
            )}
            <button type="button" aria-label="Replay narration" onClick={player.play}>
              <RotateCcw aria-hidden="true" /> Replay
            </button>
          </>
        )}
        {inLesson && !completed && (
          <button
            type="button"
            aria-label="Next section"
            disabled={end}
            onClick={() => player.goTo(section + 1)}
          >
            Next <ChevronRight aria-hidden="true" />
          </button>
        )}
        {completed && (
          <button type="button" onClick={() => player.goTo(0)}>
            Start over
          </button>
        )}
        {aside && (
          <button type="button" className="speech-action" onClick={() => player.goTo(section)}>
            Continue lesson
          </button>
        )}
      </div>
    </section>
  );
}
