# Swim Visual Coach

Study Total Immersion freestyle from five fixed camera angles. Pick one
coaching cue, compare efficient form with a common error, and inspect the
swimmer's position at the moment a hand enters the water.

## Try the guided Two-Beat Kick lesson

Open **Two-Beat Kick**, choose **Fundamentals** (2 min 56 sec) or
**Advanced** (3 min 22 sec), then choose **Start guided lesson**.
These durations cover the narration. Take as long as you like to answer.

- **Watch** follows the hand and foot in close-up. **Connect** puts them
  together at quarter speed and shows the turn from underwater.
- **Compare** lines up the hand entries in two lanes so you can isolate the
  extra kicks. Advanced adds a closer look at ankle timing and the resting foot.
- **Challenge** freezes just before entry on each side. Choose the foot, watch
  the replay and retry any missed pairing. Mastery stays under your control.
- Pause, replay, mute or use **Still frames**. Reduced motion starts with stills.
  The transcript stays visible. If audio fails, advance with the arrows or
  replay to retry. **Exit lesson** or Escape returns to manual practice.

This lesson plays 18 self-hosted MP3 clips on demand, with no speech service
or API key. The AI voice was rendered offline with
[Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M)
and the stock American English `af_heart` voice. The voice model stays out of
the app. When editing a line in `src/data/kickScript.json`, replace its matching
file in `public/audio/two-beat` and verify the spoken cue against the camera
timing in `src/lib/kickTour.js`.

## Inspect a stroke

- In **Two-Beat Kick**, select **Entry timing**. The swimmer pauses at entry
  and highlights the entering hand and opposite leg. Choose **Entry** again
  to see the other side.
- In **Head Roll Breathing**, select **One goggle** for a close-up. Choose
  **Breath** to inspect the next turn.
- Use the frame buttons or press `,` and `.` to move back or forward by 1/30
  of a second. Frame steps and jumps pause playback. Press Space to resume
  when the lesson background has focus.
- The count follows each hand entry since the demonstration last crossed
  the end of the lane. It also updates when you step backwards. In the
  paired view, the count follows the efficient swimmer. It describes the
  animation and does not measure your own stroke count.

## Listen during manual practice

Choose **Narrate** beside the frame controls. The first time you turn it on,
**Full lesson** plays five short sections. The coach points out the movement,
explains how it works and why it matters, compares the two forms, and ends
with something to watch on the next pass.

- **Back** and **Next** move between sections. **Replay** repeats the current
  one. **Resume** restarts the section you paused.
- Pausing the swimmer leaves the explanation running so you can study a frame.
  Select a focal point or jump to a stroke phase to hear a short observation.
  Choose **Continue lesson** to return to the section you left.
- Choose **Quick cue** when you only want a reminder. Voice and speaking pace
  are saved when browser storage is available. Playback speed controls the
  swimmer separately.
- The browser supplies the voices. If audio is unavailable, use the same
  controls to read each section. Changing drills starts the new lesson.
  Finishing the audio leaves mastery up to you.

## Stack

- React
- Vite
- TailwindCSS
- Framer Motion
- React Three Fiber
- Vitest + React Testing Library
- Playwright browser acceptance checks

## Development checks

```bash
npm ci
npm run lint
npm test
npm run build
```

Pull requests run the full check suite on Node.js 20 and 22.

Run these checks in Chromium using the GitHub Pages base path.

```bash
npx playwright install --with-deps chromium
DEPLOY_TARGET=gh-pages npm run build
DEPLOY_TARGET=gh-pages npm run test:browser
```

The browser script starts and closes its own preview server. Set `SWIM_QA_DIR`
to choose where screenshots and `verdict.json` are written. An existing Chromium
installation can be selected with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
Pull requests also run this browser suite on Node.js 22.

See [the coaching workspace acceptance record](docs/coaching-workspace-acceptance.md)
for the checked flows and a preview of the design.

## Features

- 3D lane with an articulated freestyle swimmer
- Correct vs common-error motion profiles
- Ghost overlay and side-by-side comparison
- Hydrodynamic drag readout (form, wave, skin)
- A visible, phase-grouped learning path through all 14 lessons
- A focused 3D practice stage with separate coaching guidance and full lesson notes
- Explicit mastery tracking and automatic return to the last lesson
- Breathing and rhythm coaching
- Playback, restart, camera, and guide controls, with selectable focal points
- Keyboard shortcuts, accessible onboarding, and reduced-motion support
- Five-part spoken lessons, short cues, captions and independent speech pace
- Self-hosted fonts and responsive desktop, laptop, and phone layouts
- Lesson notes and navigation remain available if 3D rendering fails
- A warning when progress can only be kept in memory

## Curriculum Progression

1. Superman Glide
2. Lazy Flutter
3. Chest Press → Hip Rise
4. Skating Position
5. Head Roll Breathing
6. Sweet Spot
7. Single Switch
8. Triple Switch
9. Two-Beat Kick
10. Rhythm Swim
11. Continuous Flow
12. Stroke Count Efficiency
13. Effortless 25
14. Efficient vs Rushed

## Hydrodynamic drag

The lane illustrates three sources of drag.

- **Form** — the hole the body punches (head lift, hanging hips, wide recovery)
- **Wave** — splash, bounce, and bow wave
- **Skin** — extra friction from thrashy kicking

Quiet water is the tell. Switch **Efficient** and **Common error**, then use **Head-on** to see the frontal plate.
These estimates describe the animated swimmer only.

## Future Systems

- AI voice-guided coaching
- Swim telemetry integration
- Camera-based stroke analysis
- Mobile poolside mode
- Exportable social clips

## Vision

Build a calm, visually elegant coaching system that teaches swimming through motion clarity, balance, rhythm, and reduced cognitive overload.
