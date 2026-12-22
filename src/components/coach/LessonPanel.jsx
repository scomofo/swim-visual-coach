import { ArrowLeft, ArrowRight, Check, Lightbulb, Waves } from 'lucide-react';
import { DRILLS, DRILL_ORDER } from '../../data/drills';
import { drillText } from '../../lib/coaching';
import { useCoach } from '../../store/coach';
export function LessonPanel() {
  const drillId = useCoach((s) => s.drill);
  const mode = useCoach((s) => s.mode);
  const completed = useCoach((s) => s.completed);
  const markComplete = useCoach((s) => s.markComplete);
  const unsaved = useCoach((s) => s.unsavedDrills.length);
  const retryProgressSave = useCoach((s) => s.retryProgressSave);
  const setDrill = useCoach((s) => s.setDrill);
  const drill = DRILLS[drillId];
  const idx = DRILL_ORDER.indexOf(drillId);
  const done = Boolean(completed[drillId]);
  const last = idx === DRILL_ORDER.length - 1;
  const navigate = (id) => {
    const title = document.getElementById('practice-title');
    setDrill(id);
    // The lesson panel remounts. Move focus once the new title is in the DOM.
    requestAnimationFrame(() => {
      if (!title?.isConnected || useCoach.getState().drill !== id) return;
      title.focus({ preventScroll: true });
      title.scrollIntoView?.({ block: 'nearest' });
    });
  };

  return (
    <aside className="lesson-panel" aria-label="Lesson guidance">
      <div className="panel-heading">
        <Lightbulb
          className="size-4 text-accent"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <h2 className="eyebrow">The coaching cue</h2>
      </div>
      <blockquote className="coach-cue">{drill.coach}</blockquote>
      <div className="watch-card">
        <span className="eyebrow">Watch for this</span>
        <p>{drillText(drill, mode)}</p>
      </div>
      <details className="lesson-notes">
        <summary>Read the full lesson</summary>
        <p>{drill.description}</p>
      </details>
      <div className="practice-note">
        <Waves className="size-4 shrink-0 text-accent" aria-hidden="true" />
        <p>
          Learn the cue here. Mark it mastered when you can use it comfortably
          in the water.
        </p>
      </div>
      <button
        type="button"
        onClick={() => markComplete(drillId)}
        disabled={done}
        className="mastery-button"
      >
        <Check className="size-4" aria-hidden="true" />
        {done ? 'Mastered' : 'Mark mastered'}
      </button>
      {unsaved > 0 && (
        <div className="mt-3 rounded-lg border border-amber-200/30 bg-amber-200/5 p-3 text-xs leading-5 text-amber-100">
          <p role="alert">
            This browser couldn’t save {unsaved === 1 ? 'one drill' : `${unsaved} drills`}.
            Refreshing or closing this tab will lose that progress.
          </p>
          <button
            type="button"
            className="mt-1 min-h-9 font-medium underline underline-offset-4"
            onClick={retryProgressSave}
          >
            Try saving again
          </button>
        </div>
      )}
      <div className="lesson-navigation">
        <button
          type="button"
          aria-label="Previous drill"
          disabled={idx === 0}
          onClick={() => navigate(DRILL_ORDER[idx - 1])}
          className="previous-button"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={last}
          onClick={() => navigate(DRILL_ORDER[idx + 1])}
          className="next-button"
        >
          Next drill
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>
      <p className="next-lesson">
        {last ? (
          'Keep exploring or revisit any lesson.'
        ) : (
          <>
            Up next<span>{DRILLS[DRILL_ORDER[idx + 1]].title}</span>
          </>
        )}
      </p>
    </aside>
  );
}
