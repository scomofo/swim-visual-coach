import script from '../data/kickScript.json';
import { getProfile } from './swim/profiles';
import { nextPhaseTime } from './swim/timeline';

const profile = getProfile('twoBeatKick', 'correct');
const left = nextPhaseTime(profile, 0, 'Entry');
const right = nextPhaseTime(profile, left, 'Entry');

export const chapters = [
  { title: 'Watch', steps: ['intro', 'hand', 'foot'] },
  { title: 'Connect', steps: ['pair', 'roll', 'mirror', 'count'] },
  { title: 'Compare', steps: ['compare', 'gap', 'reset', 'precision', 'balance', 'unmarked'] },
  { title: 'Challenge', steps: ['predictRight', 'revealRight', 'predictLeft', 'revealLeft'] },
];

export function tourSteps(advanced) {
  return chapters
    .flatMap(({ steps }) => steps)
    .filter((id) => advanced || (id !== 'precision' && id !== 'balance'));
}

// The model has long holds on each side. Cut to a short window around a
// real entry, with the downbeat timed to the recorded phrase in each shot.
function closeShot(beat, at, rate = 0.25, lead = 1.1, follow = 0.55) {
  return (t) => beat + Math.max(-lead, Math.min(follow, (t - at) * rate));
}
const both = (t, duration) => left - 1.65 + ((right - left + 3.3) * t) / duration;
const compare = (t) => left - 1.32 + t * 0.32;
const still = (at) => () => at;

const shots = {
  intro: ['Find the two beats', 'quarter', null, both],
  hand: ['The right hand', 'hand', 'rightHand', closeShot(right, 8.8, 0.15, 1.32)],
  foot: ['The left foot', 'foot', 'leftFoot', closeShot(right, 5.5, 0.17, 0.94, 0.92)],
  pair: ['Match the timing', 'overhead', 'rightTiming', closeShot(right, 5.1, 0.25, 1.28)],
  roll: ['Follow the hips', 'under', 'hips', closeShot(right, 5, 0.24, 1.22, 1.3)],
  mirror: ['Switch sides', 'overhead', 'leftTiming', closeShot(left, 5.1, 0.25, 1.28)],
  count: ['Count one cycle', 'side', null, both],
  compare: ['Same hands, different kicks', 'overhead', null, compare],
  gap: ['Between the entries', 'overhead', null, (t) => left + 0.6 + t * 0.38],
  reset: ['Return to the quiet kick', 'side', 'leftTiming', closeShot(left, 5.7, 0.25, 1.42, 1.04)],
  precision: ['The low point', 'side', 'rightTiming', closeShot(right, 10.8, 0.11, 1.2, 0)],
  balance: ['The resting foot', 'under', 'leftTiming', closeShot(left, 8.3, 0.145, 1.2, 0.68)],
  unmarked: ['Follow both sides', 'quarter', null, both],
  predictRight: ['Right hand approaching', 'overhead', null, still(right - 0.42)],
  predictLeft: ['Left hand approaching', 'overhead', null, still(left - 0.42)],
  revealRight: [
    'Right hand, left foot',
    'overhead',
    'rightTiming',
    closeShot(right, 3.75, 0.25, 0.94, 0),
  ],
  revealLeft: [
    'Left hand, right foot',
    'overhead',
    'leftTiming',
    closeShot(left, 3.7, 0.25, 0.93, 0),
  ],
  complete: ['Both sides connected', 'quarter', null, both],
};

export function shotFor(id) {
  const [title, view, highlight, timeAt] = shots[id];
  const paired = id === 'compare' || id === 'gap';
  const chapter = chapters.findIndex((item) => item.steps.includes(id));
  const clip = id === 'complete' ? 'finish' : id;
  const text = script[clip];
  return {
    id,
    title,
    view,
    highlight,
    paired,
    timeAt,
    clip,
    text,
    chapter: chapter < 0 ? chapters.length - 1 : chapter,
    trails: !!highlight && highlight !== 'hips',
    question: id.startsWith('predict'),
    reveal: id.startsWith('reveal'),
    estimatedSeconds: text.split(/\s+/).length / 2.3,
    stillTime: id.startsWith('predict')
      ? timeAt()
      : id === 'gap'
        ? left + 2.4
        : ['hand', 'foot', 'pair', 'roll', 'precision', 'revealRight'].includes(id)
          ? right
          : left,
  };
}
