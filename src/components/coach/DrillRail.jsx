import { useLayoutEffect, useRef } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { DRILLS, DRILL_ORDER } from '../../data/drills';
import { cn } from '../../lib/utils';
import { useCoach } from '../../store/coach';
const PHASES = [...new Set(DRILL_ORDER.map((id) => DRILLS[id].phase))];
export function DrillRail() {
  const drill = useCoach((s) => s.drill);
  const setDrill = useCoach((s) => s.setDrill);
  const completed = useCoach((s) => s.completed);
  const doneCount = DRILL_ORDER.filter((id) => completed[id]).length;
  const groups = useRef(null);
  const activeStep = useRef(null);

  useLayoutEffect(() => {
    const rail = groups.current;
    const step = activeStep.current;
    if (!rail || !step) return;
    // Scroll only the horizontal rail. Moving the whole page here would
    // pull the swimmer out of view during practice.
    const revealStep = () => {
      if (rail.scrollWidth <= rail.clientWidth) return;
      const bounds = rail.getBoundingClientRect();
      const rect = step.getBoundingClientRect();
      if (rect.left < bounds.left) rail.scrollLeft += rect.left - bounds.left;
      else if (rect.right > bounds.right) rail.scrollLeft += rect.right - bounds.right;
    };
    revealStep();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(revealStep);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [drill]);

  return (
    <nav className="drill-rail" aria-label="Curriculum">
      <div className="rail-heading">
        <p className="eyebrow">Your learning path</p>
        <h2>Build a better stroke.</h2>
        <p className="rail-progress">
          {doneCount} / {DRILL_ORDER.length} mastered
        </p>
        <div
          className="rail-progress-track"
          role="progressbar"
          aria-label="Mastered drills"
          aria-valuenow={doneCount}
          aria-valuemin={0}
          aria-valuemax={DRILL_ORDER.length}
        >
          <span
            style={{ width: `${(doneCount / DRILL_ORDER.length) * 100}%` }}
          />
        </div>
      </div>
      <div className="drill-groups" ref={groups}>
        {PHASES.map((phase) => (
          <div className="drill-group" key={phase}>
            <p className="phase-label">{phase}</p>
            {DRILL_ORDER.filter((id) => DRILLS[id].phase === phase).map(
              (id) => {
                const active = id === drill;
                const done = Boolean(completed[id]);
                return (
                  <button
                    type="button"
                    key={id}
                    ref={active ? activeStep : null}
                    onClick={() => setDrill(id)}
                    aria-current={active ? 'step' : undefined}
                    className={cn('drill-link', active && 'is-active')}
                  >
                    <span
                      aria-hidden="true"
                      className={cn('drill-number', done && 'is-complete')}
                    >
                      {done ? (
                        <Check className="size-3.5" aria-hidden="true" />
                      ) : (
                        String(DRILL_ORDER.indexOf(id) + 1).padStart(2, '0')
                      )}
                    </span>
                    <span>
                      {DRILLS[id].title}
                      {done && <span className="sr-only"> · mastered</span>}
                    </span>
                    {active && (
                      <ChevronRight
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              },
            )}
          </div>
        ))}
      </div>
      <p className="rail-note">
        Go at your own pace.
        <br />
        Every lesson is yours to explore.
      </p>
    </nav>
  );
}
