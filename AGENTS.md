# Shared Aquarium development handoff

Shared Aquarium is a small browser aquarium co-developed by two partners. It should feel like a dotted notebook drawing that came to life. The main interaction is learning how to approach a shy eel on his terms. Gentle attention can change his behavior, and a blink, lean, or moment of hesitation can be rewarding on its own. Keep full swims occasional and keep the page playful, quiet, and a little awkward.

This handoff describes the `shared-aquarium-v3.zip` source that included the handwritten lab, three books, and two shrimp as of November 28, 2026. Treat the shipped code as the authority on current behavior and the backlog below as requested design work. `README.md` is the player-facing setup and publishing guide.

## Run the project

The project root is the folder containing `index.html`, `lab.html`, `style.css`, `lab.css`, `js/`, `assets/`, and `.nojekyll`. The site is buildless HTML, CSS, and JavaScript with local WebP art and a bundled handwriting font. Scripts are classic deferred scripts loaded in dependency order from the HTML. They expose small `window` APIs and run without npm, a bundler, a server-side runtime, or external services. Keep relative paths so the site works under a GitHub Pages repository subpath.

From the project root, run `python3 -m http.server 8000`. Use `/` for the aquarium and `/lab.html` for the behavioral lab. Opening `index.html` directly is supported for a quick look. Use localhost or HTTPS when testing storage across pages, audio permissions, and **Apply to aquarium**. Keep `.nojekyll` with GitHub Pages releases. There is no packaged test suite.

## Source map

| Path | Responsibility |
| --- | --- |
| `index.html`, `style.css` | Tank, transparent water, art layers, LED, gauges, tools, books, responsive sizing and hit areas |
| `js/aquarium.js` | Main controller. Samples input, classifies gestures, ticks the eel, queues stimuli, handles preview messages and applied-config storage events |
| `js/behavior/engine.js` | Utility engine with variable integration, recovery, cooldowns and weighted action choice |
| `js/behavior/eel-config.js` | Eel schema, stimulus effects, defaults, tunable ranges and config validation/storage |
| `js/behavior/eel-mind.js` | Eel-specific stimulus mapping, action eligibility and scores, and short-lived decision state |
| `js/creatures/eel.js` | Eel routes, physical response, pose selection, blinking, hesitation, reverse travel and return |
| `js/creatures/eel-drawing.js` | Eel canvas rendering, cel distortion, curved path drawing and the rock occlusion mask |
| `js/creatures/shrimp.js`, `js/shrimp-scene.js` | Per-shrimp behavior and a separate scene adapter that supplies snapshots, shell position and sprite rendering |
| `js/lab.js` | The in-tank environment. LED, pH, temperature, shell placement and Night Observer reports |
| `lab.html`, `lab.css`, `js/developer-lab.js` | The developer lab for tuning the eel, with a live tank iframe and handwritten notebook styling |
| `js/session.js` | Detects the lab iframe and chooses browser-local or in-memory storage |
| `js/wall.js`, `js/drag-tool.js` | Erasable glass art, freehand ink and shared pointer-capture mechanics for draggable tools |
| `js/sound.js` | Procedural splashes, optional microphone analysis and optional on-device English speech recognition |
| `assets/` | Transparent artwork, warm paper texture and local font. `assets/eel/`, `assets/shrimp/` and `assets/books.webp` hold the creature cels and book stack |

## Implemented features

- **Eel.** One eel lives behind a large rock with a visible head, intermittent blinks, and small responsive leans, tucks, sways and contractions. Gentle repeated motion near the head encourages investigation or a partial peek. A rare full swim curls in a circle, with the body following the head, then returns to shelter. Anxiety can produce hesitation, retreat, or briefly hiding entirely. There are left and right exits. Full swims use the right-side return point.
- **Player input.** Mouse hover and strokes, touch strokes with a captured primary pointer, circle and wave recognition, a short directional response when slowly moving away, sudden-motion startle, and a repeated-tap stimulus. Enter or Space toggles quiet presence while the tank has focus. Gesture responses range from small physical changes to changes in the probabilities of later actions.
- **Environment.** The on/off LED is in the upper-left inside the glass and its switch is outside on the left. The bottom-left thermometer (20–29 °C) and pH strip (6.4–8.0) are native sliders with small readings. Their values, the light, and the acts of adjusting them affect the eel. They work with keyboard arrows as well as pointer input.
- **Shell and observation.** The shell begins beside the tank. Picking it up sends a stimulus. Dragging over the water plays a splash, dropping in water places it at a sand site, and activating the shell without dragging places or cycles it. Dropping outside restores its previous state. On the next reopen after placement, or another reopen at least 15 minutes after the last check, it can move to another site. The Night Observer records the location change on the glass. This is a reopen check in `js/lab.js`.
- **Glass tools.** Research sketches sit directly on the glass. Select the marker to draw with a mouse or finger. Drag the sponge to erase only what it touches, or activate it to wipe the whole glass. The paper icon restores the built-in notes and any shell report. Erased built-in ink and player strokes persist separately. The current build has no sticky-note editor or music-note icon.
- **Shrimp and books.** Two small shrimp spend most of their time on the floor. Each repeats the scoop, lift, and mouth gesture called *shromping*, occasionally twitches its antennae, stops completely, wanders, climbs onto the rock or an offered shell, or swims a short arc. One can approach the other while it shromps. Their rhythms and decisions are independent. The book art outside the lower-left of the tank contains *My Eel Never Comes Out*, *Shy Eels*, and *Eel Attachment to Rocks*.
- **Sound.** The shell and an eel sufficiently far into a full swim trigger different quiet procedural splashes. The eel splash is a once-per-trip approach waypoint, with the threshold set per exit. Browser audio unlocks on user interaction. Optional humming can request microphone permission after the first tank interaction and recognizes a long hum, a rising hum, and two short hums. Audio analysis is local and audio is neither stored nor uploaded. The microphone stops on hide/page exit. A quotation-mark tool appears only if the browser reports compatible installed on-device `en-US` speech recognition. It listens briefly for “hello eel” or “come out.”
- **Developer lab.** `lab.html` runs the real aquarium in an iframe and shows live variables, the selected impulse, weighted scores and unavailable actions. It allows adjusting traits, each stimulus’s effects, action weights, and recovery. **Try in preview** enqueues an impulse once or applies a rate input for about three seconds. **Save draft** persists draft controls, **Reset draft** restores defaults in the preview, and **Apply to aquarium** writes the current normalized config for the playable tank in that browser. Reset followed by Apply restores the playable defaults. Preview tools and notes use their own transient state. Real mic input is disabled in the preview, and the lab can inject its equivalent stimuli.

## Eel behavior

### State and tuning

The five variables are normalized to `0–1` and initialized to the baselines. Recovery is an exponential drift back toward baseline, with the configured rate in reciprocal seconds. Current values, trip state and cooldowns live in memory for one page instance. Config traits persist only through the saved or applied config.

| Variable | Default baseline | Default recovery | How it matters |
| --- | ---: | ---: | --- |
| Trust | 0.22 | 0.036 | Gentle engagement can build it. It favors investigating, peeking, and swimming. Startle and repeated taps lower it. |
| Anxiety | 0.31 | 0.135 | Fright and repeated taps drive it up. High anxiety blocks emergence and favors staying, hesitating, or retreating. |
| Curiosity | 0.28 | 0.060 | Gestures, the shell, sounds, and long quiet stretches can raise it. It helps drive exploration. |
| Stimulation | 0.16 | 0.230 | Motion and sound can raise it. It contributes to orienting and hesitation. Too much weighs against a full swim. |
| Energy | 0.78 | 0.046 | Rest and suitable water can raise it, and trips spend it. It helps enable a swim. Low energy can favor retreat. |

Personality defaults are **shyness `0.67`**, **rock attachment `0.77`**, and **sensitivity `0.60`**. Shyness and attachment bias action scores toward shelter and hesitation. Sensitivity scales stimuli with a sensitivity coefficient. Preferred water is pH `7.25` and `24 °C`. Fit influences the ongoing inputs and can reverse their effect far enough from the preferred values. The environment starts with the LED on, pH `7.2` and `24 °C`.

### Data flow and decisions

1. `aquarium.js` ticks every 80 ms while the document is visible. It passes presence, gesture, stroke strength, target, startle/taps, water conditions and queued stimuli to `AquariumCreatures.eel().tick(...)`. The head positions are normalized to `.world`. On resize or scroll, clear stale pointer trails and remeasure against that same rectangle.
2. `eel-mind.js` translates the inputs and current trip state into named stimuli. Sustained inputs use effects per second and one-shot signals apply once. The utility engine sums effects, applies recovery, clamps variables, advances cooldowns, and returns weighted scores with action availability.
3. The competing actions are **stay at the rock**, **investigate**, **peek out**, **swim a circle**, **hesitate**, and **retreat**. The eel mind sets eligibility using state and trip conditions before sampling eligible scores with softmax weighting. A zero weight disables an action. Default choice jitter is `0.19`; typical decision intervals are `0.75–1.38 s`. Startle and repeated taps can trigger an immediate reconsideration. Peek and swim have separate gates and cooldowns (`7.5 s` and `26 s` by default). For example, a new swim needs energy over `0.53`, anxiety below `0.33`, and sufficient trust/curiosity. Finishing a trip lowers exploratory pressure and starts a short settling period.
4. The mind returns a choice plus orientation, reach, calmness, energy and stimulation. `eel.js` translates those into motion. A hesitation backs the route up slightly, a retreat reverses it, and a swim can complete or be cut short. The canvas renderer consumes pose and position. Tune default effects and weights in `eel-config.js`, adjust eligibility in `eel-mind.js`, adjust physical movement in `eel.js`, and keep art warping in `eel-drawing.js`.

`window.AquariumBehavior.create({ config, stimuli, random })` is the reusable kernel. Its interface includes `step`, `score`, `choose`, `coolDown`, `snapshot`, and `reconfigure`. It takes no DOM references. Shrimp currently use their own lightweight state machines with `tick`, `snapshot`, a draw callback, and optional injected randomness. A future creature can adopt the kernel without routing its actions through the eel’s mind.

## Animation, layers and state boundaries

- `.world` is a `2.1:1` coordinate plane within the tank, anchored at its base and resized on narrow screens. The eel canvas is `1050 × 500`. Four eel cels (`still`, `bend`, `stretch`, `blink`) share `448 × 98` art bounds and a stable head anchor. The `716 × 338` rock drawing and matching mask must stay registered. The renderer bends reused art in short strips, bends it along the head’s trail on a circle, and subtracts the rock silhouette from the eel canvas via `destination-out`. This keeps the eel hidden behind the rock and the dots visible through the ink outline.
- The separate glass-ink canvas redraws on change. Marker coordinates are stored on a normalized `0–1000` grid, and built-in notes are erased using a `64 × 64` grid. The overlay receives pointer events only in marker mode, and the instrument hit areas sit above it. Shell and sponge use pointer capture and clean up on cancellation or lost capture. Keep overlay art and shrimp sprites out of the pointer hit path.
- The shrimp adapter ticks at 5 frames per second, reads both snapshots before advancing either creature, and positions transparent sprite cells with no CSS tween. Each sheet has seven horizontal `70 × 66` logical cells at 2× pixel resolution: still, scoop, lift, mouth, antenna twitch, step, and swim. The shrimp stop animating in hidden documents or with reduced motion enabled. The eel’s reduced-motion mode suppresses decorative wobble, waves and pose changes, and retains the main routes and blink. Keep visible motion understated and use static holds and a few reused drawings. Use the eel’s 80 ms simulation tick to advance state and select held art poses.
- Tank settings and shell observation use `aquarium-lab-v1`; wall erasures use `aquarium-glass-wipe-v1`; marker strokes use `aquarium-marker-v1`; prior listening permission is tracked by `aquarium-listening-v1`. The tuning keys are `aquarium-eel-draft-v1` and `aquarium-eel-applied-v1`. Preserve old saves and normalize input before applying it. These records are browser-local. The lab iframe uses a separate in-memory store, communicates via source- and origin-checked `postMessage`, and receives draft changes without applying them to the real tank. An open play tab can pick up an explicitly applied config through the storage event.

## Visual direction

- Keep the warm off-white dotted notebook background visible behind the transparent water, through the rock artwork, and around the tools. Keep the rock and books in the existing ink palette. The user wants the rock’s hatching sparse.
- Preserve the user's handmade line quality, wobble, awkward proportions and uneven writing. For new creature motion, reuse a few transparent drawings, leave noticeable pauses, and use discrete frame changes. Avoid polished gradients on sprites, automated smoothing that regularizes the drawings, or realistic/cute redesigns.
- Keep the glass visually quiet. The handwritten observations and small instrument readings belong to the scene. Keep instructions and generic status text out of the visible tank UI. Supply accessible names, keyboard alternatives and focus indicators. The lab can show labels and numeric values and should retain its pencil controls and field-notebook layout.
- Keep prop art separate from behavior. Use small transparent local assets and procedural audio where feasible. Preserve legibility and tappability on narrow screens, especially around the water gauges and the tool row.

## Known limitations and unfinished work

These current-build limitations are grounded in the source or prior verification. Keep requests below distinct from confirmed defects.

| Area | Current limitation |
| --- | --- |
| Eel contact and following | `nearEel` accepts a broad radius around the current head **or** the home head. It has no cheek hit area. Directional following is limited to a small, brief offset for the recognized `away` gesture. Stroke feedback is mostly the eel's own motion. |
| Swim routes | Both full-swim routes end at the right-side exit (`destination = 1`). A right-side start can return to the same side. The source supports two exits but does not alternate return sides. The splash timer approximates emergence using route age. |
| Shrimp spacing | They can approach each other, but there is no sprite collision detection, collision pause, or collision feedback. Paths can overlap in the foreground. |
| Narrow preview | The earlier 390 px iframe check measured about 2 px of internal overflow with the widened mobile `.world`. The iframe hides overflow. Retest alignment and clipping if the tank frame, world, or preview width changes. |
| Local persistence and audio | No cross-device state, offline simulation, or remembered eel relationship. Local file URLs have inconsistent storage behavior and **Apply to aquarium** is disabled there. Mic input and speech depend on browser support and permission. A browser without an installed compatible speech pack should keep the quote tool hidden. |
| Sticky notes | A prior revision removed the virtual sticky-note tool in favor of the marker. The latest request says to preserve sticky notes. The current archive contains the marker and erasable handwritten glass notes, with no sticky-note editor. Preserve the glass tools and treat restoration or migration of the older sticky-note feature as unresolved scope. |

### Requested revisions pending in this archive

| Request | Intended behavior |
| --- | --- |
| Notebook page | Add a more realistic dotted-paper surface with visible page edges while retaining the transparent water and handmade composition. |
| Eel contact and movement | Give the eel a cheek-specific response to gentle repeated stroking. Bring out subtle contractions, sway, blinks and hesitant, limited sinuous emergence. Make his directional following easier to read while keeping his shyness and the rarity of a full exit. |
| Tactile feedback | Hand-drawn finger cursor. Add subtle local ripples, a slight bend or indentation where the eel is stroked, delayed sway, and very soft watery rubbing/swish sound shaped by motion and rhythm. Use Web Audio with the existing unlock and optional-mic behavior. |
| Collectible stickers | Holographic paper stickers appear gently and can be placed by the player with a soft placement sound. **Eel Summoner** for first full emergence, **Most Patient** after three minutes of waiting, and **Most Gentle** after two minutes without clicking. Active-time and reset semantics are still open. |
| Shrimp refinement | Bring the shrimp ink even closer to the eel’s line style while retaining their independent floor shromping. A requested follow-up adds a brief stop and question marks when they collide. |
| Feeding, waste and cleaning | Add a food jar and food particles. The eel gets hungry about every five minutes, grows grumpy if unfed, and gains a modest amount of trust when fed. Waste appears near the rock about every five minutes, increases with feeding, and accumulates until cleaned. Add a sucker fish on the front glass with an opening/closing suction mouth that cleans the tank. How the timers and cleaning interact is still to be designed. |
| Five-book stack | Keep *Eel Attachment to Rocks*, *Shy Eels*, and *My Eel Never Comes Out*. Add *How to Get Your Eel Out from Behind Its Rock* and *Eel Reproduction: World’s Biggest Mystery*. Keep the stack small, outside the water, and hand-lettered. |
| Second rock and partner decision | One partner proposes a new rock and the other accepts or rejects via hand-drawn controls. An accepted rock goes opposite the original and is larger, darker, and more indented. The eel avoids it, shows distress, sinks, and has visible thoughts. A browser-local interaction can be prototyped on the current stack. A real two-device approval flow needs shared state and a separate hosting/data decision. |

## Guidelines for future changes

1. Extend the existing static project in small changes. Keep the quiet play surface, current tools, shell reporting, microphone fallback, glass art, the eel lab, and independent shrimp working. Add runtime dependencies or server services only when a requested feature genuinely needs them.
2. Keep input → stimulus → decision → physical response → rendering separate. Use named `aquarium:stimulus` events for relevant impulse inputs and `aquarium:splash` for the existing splash sounds. When introducing an eel stimulus, register its mode, readable label, default effects, and sensitivity in `eel-config.js` so tuning and normalization include it. Effects for sustained input are per second. Avoid double-applying impulse effects on every tick.
3. Match normalized world coordinates and layering before changing hit tests, routes, rock masks, or tank aspect ratio. Tune feedback and action probability separately. Check both exits, a rare complete lap, a reversal, and at least one quiet visit. Maintain a useful range between a small reaction and a full emergence.
4. Keep browser state isolated. Use the session storage interface for persistent features so the lab does not write play data. Validate older or partial saves, keep drafts separate from applied values, and avoid duplicate one-time awards if future persistent state is added. Use hidden-tab behavior, reduced motion, permission-denial paths, and cleanup on cancelled gestures. Preserve the late-requested distinction between sticky notes and the existing glass art.
5. Smoke-test served pages at desktop and around 390 px. Try quiet presence, a repeated stroke, a fast motion and repeated taps. Exercise the switch, keyboard gauge controls, shell click and drag, marker, sponge, restoration and reload. Verify both shrimp render and animate independently. In the lab, confirm readings, try a stimulus, save a draft and confirm that applying is the only action that updates the playable eel config. Check audio with permission allowed and denied when working on sound. Prefer deterministic random injection for checks on the engine or shrimp.
6. Keep releases as plain files with relative paths and `.nojekyll`. Check references and run `node --check` on changed scripts. When exporting a ZIP, include the project files at its root and exclude scratch experiments, upload sources, intermediate art and preview harnesses.
