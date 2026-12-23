# Coaching workspace acceptance

The workspace keeps the learning path, demonstration, and coaching cue visible
together on desktop. Playback controls are grouped beneath the stage, and full
lesson instruction remains available in expandable notes. The narrow layout
stacks these areas and lets the curriculum scroll within its own rail.

## Guided Two-Beat Kick checks

1. From **Common error**, open the guided lesson. Pause during the intro,
   resume and replay. Listen for a single voice, including when entering from
   **Narrate**. Switch tabs and confirm playback waits for you to return and resume.
2. In **Connect**, watch the mint hand and amber foot markers on opposite
   sides. In **Compare**, the upper swimmer should glide while the lower
   swimmer keeps kicking. Check that the arms stay synchronized. Afterward
   a single efficient swimmer should return, then the markers disappear.
3. Start **Advanced**. Check the low point of the ankle and the return of the
   resting foot before the unmarked demonstration. Use **Still frames** to
   study the poses without moving the swimmer.
4. In **Challenge**, wait after the prompt. There should be no markers or
   automatic answer. Try a wrong answer, watch the replay and retry. Solve
   both sides, then exit. Check that manual form, camera, and mastery are unchanged.
5. Test audio and chapter changes on an iPhone in Safari and on desktop.
   With audio unavailable, check that each step has a readable transcript and
   waits for manual advance. Check **Replay step** after restoring audio.

The Chromium suite plays the shipped audio on desktop and a touch viewport.
It tests the controls and challenge flow. A device listening check is still
needed to assess vocal quality and timing on a physical phone.

## Checking the demonstrations

1. In **Two-Beat Kick**, use Side and Overhead at 1× and 0.25×. Count
   the downbeats for two left/right pairs before selecting a focal point.
   Expect one opposite-leg downbeat per entry, with quiet legs during the
   glide. Select **Entry timing** and step either way to inspect the pairing.
   **Common error** should still show extra kicks.
2. In **Head Roll Breathing**, select **One goggle** and jump to **Breath**
   again. Check that the upper lens and mouth clear the water and the other
   lens stays submerged on both sides. Check that **Sweet Spot** holds still.
3. Use **Under** in the first three drills to watch the feet at the surface.
   Check for a small kick in **Lazy Flutter** and no kick in **Chest Press**.
4. In **Stroke Count Efficiency**, count along from restart through a lane
   reset, then step backwards over an entry. The count follows the animation.
   Switch to **Head-on** with guides enabled to compare the widths of the
   two forms.
5. On a phone, start with a fresh session in landscape, scroll the welcome
   dialog and tap **Begin practice**. In portrait, advance a lesson and check
   that the title and swimmer come back into view. Reload and check the
   selected item in the learning path.

Tests cover stroke timing, world-space positions, camera sightlines and
navigation. Chromium checks also exercise a denied save, a failed 3D download,
unavailable WebGL and a lost graphics context. The commands under **Reproduce**
run the current suite. The browser script records its main checks in
`verdict.json` and reports three separate graphics recovery checks in the log.

For an instructor review, record the commit, drill, camera and time for any
movement that is hard to follow. Physical phones, Safari and spoken audio
quality still need hands-on checks.

## Checking narration on a device

1. Open **Two-Beat Kick** and choose **Narrate**. Listen through the five
   sections. Check the pronunciation, pauses, and agreement between the
   displayed text and speech. The lesson should end without looping.
2. Replay the lesson. During the explanation choose **Entry timing**, then
   **Entry**. The two cues should name opposite hand and foot pairs. Use
   **Continue lesson** to return to the interrupted section.
3. Pause narration, change the speaking pace and resume. The current section
   should start again while the animation keeps the original speed. Switch
   forms during section four and check that the explanation continues.
4. Switch to **Quick cue** and try **Next drill** twice in rapid succession.
   Only the final voice should continue. Turn off **Narrate** and check for
   silence after changing drills again.

The automated mobile narration check uses a simulated speech engine. It
verifies the requested words, captions, section changes and cancellation.
Listen on the target device to assess the available voices and timing.

## Historical screenshot and validation from October 2026

![Original coaching workspace with the Superman Glide lesson](coaching-workspace.png)

Recorded on October 8, 2026, using Node.js 24.19.0 on Linux and Chromium
153.0.8010.0 with software WebGL. The browser suite exercised the production
build at the GitHub Pages base path, `/swim-visual-coach/`.

| Check                           | Coverage                                                                                                                                             |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit and integration suite      | 85 tests, including playback restart, profile-switch highlights, saved-session validation, onboarding focus, native summary keys, and camera framing |
| Production checks               | ESLint and Vite build, including self-hosted font assets                                                                                             |
| Onboarding                      | Focus containment, inert background, and focus handoff to the lesson heading                                                                         |
| Curriculum                      | All 14 lessons, previous/next boundaries, full notes, and notes reset on lesson changes                                                              |
| Playback and comparison         | Pause, restart, speed, form modes, cue selection, ghost legend, and paired-lesson controls                                                           |
| Camera and keyboard             | All five views, focus mode, Escape from a focused control, background shortcuts, and native keyboard activation of summaries                         |
| Persistence                     | Explicit mastery, reload, last-lesson resume, and navigation without implicit completion                                                             |
| Responsive layout               | 1600, 1366, 1280, 1024, and 390 px widths; no document overflow, including open shortcut help                                                        |
| Preference and storage fallback | Reduced-motion starts paused and permits deliberate playback; simulated storage denial preserves practice and progress in memory                     |
| Browser diagnostics             | No application, console, shader, or failed asset responses during the successful run                                                                 |

The 3D integration tests project body bounds through the cameras for single
swimmers in both form modes and for paired swimmers across lane wraps. Browser
screenshots were also inspected for framing and layout.

## Reproduce

```bash
npm ci
npm run lint
npm test
npx playwright install --with-deps chromium
DEPLOY_TARGET=gh-pages npm run build
DEPLOY_TARGET=gh-pages SWIM_QA_DIR=/tmp/swim-qa npm run test:browser
```

The script writes screenshots and a machine-readable `verdict.json`. CI keeps
the existing Node.js 20/22 checks and adds a Chromium acceptance job on Node.js 22.

This records automated desktop browser and viewport checks. Narration controls
were exercised; spoken audio quality was not assessed. Firefox, Safari, physical
mobile devices, and swimming technique have not been evaluated in this pass.

## Next product slice

Poolside practice would give the current lessons a useful next step: let a swimmer
choose one focal point before a session and save a short reflection afterward.
That should be tested with swimmers before adding telemetry or camera analysis.
