# Shared Aquarium

A dotted notebook aquarium for a shy eel. Open `index.html` to play. The site uses plain HTML, CSS, JavaScript, and small WebP drawings.

## Visit the eel

Stroke gently near his head with a finger or cursor. He usually stays close to his rock. He might investigate, start a peek, hesitate midway, retreat, or occasionally swim the full circle and come back on the other side. A fuller swim can make a soft splash. Press Enter or Space with the tank focused to keep him company. The existing circles, wavy strokes, slow movements away, quick movements, and repeated taps still get his attention.

| Object | Interaction |
| --- | --- |
| LED switch | Light or dim the tank. |
| Thermometer and pH strip | Drag vertically or use arrow keys. Both affect the eel. |
| Food jar | Tap, click, or press Enter to sprinkle a pinch near the eel’s current rock opening. |
| Shell | Pick it up to get his attention. Drag it into the water for a splash, or activate it to drop it in a preset spot. |
| Marker | Select it, then draw on the glass with your finger or cursor. Select it again to set it down. |
| Sponge | Drag it across the glass to wipe any ink it touches. Activate it to wipe the whole glass. |
| Paper icon | Restore the handwritten research. |
| Quotation marks, when available | Try “hello eel” or “come out” using the browser’s already-installed on-device English recognition. |

On the first reopening after a shell drop, the shell turns up somewhere else. The Night Observer writes the finding on the glass. A later visit can bring another report after a break of at least 15 minutes. Tools and drawings save in the current browser.

Humming is optional. Once the browser grants permission, the tank listens while the page is visible and processes short patterns on-device. It saves no audio. The browser controls permission and shows its own microphone indicator. Water effects work independently of the microphone.

Look along the sand for two shrimp. Each scoops toward its mouth in its own rhythm, with occasional antenna twitches and still holds. They sometimes wander, climb, or swim. When they bump into one another, both stop briefly with little question marks and then pick up where they left off. The books sit outside the glass.

## Feeding and cleaning

The jar sits beside the tank. A pinch drifts down toward the rock, and the eel sometimes takes a flake from shelter. Hunger first sets in after about five minutes. If he goes unfed longer, he tends to tuck back or ignore attention. A meal helps his mood and adds only a little trust. The eel and the sucker fish can always recover from neglect.

The eel usually leaves a few little marks near the rock every five minutes, with extra marks after a meal. The sucker fish alternates between drifting along the glass, sucking, and sitting completely still. It sometimes clears a mark during a cleaning pass. Marks and a little cloudy buildup accumulate when it falls behind.

Hunger, pending food, digestion, droppings, and cleaning are saved in this browser profile along with a timestamp. Reopening the aquarium advances from the last saved time, including when the tab was closed. The simulator processes events in order and splits very long absences across updates so the page stays responsive. There is no account sign-in or cross-device synchronization. The saved state is a versioned record of environmental conditions and timers, separate from the player’s stickers and lab settings.

## Stickers on the notebook

- **Eel Summoner** appears the first time the eel clears the rock on a full swim. A partial peek does not earn it.
- **Most Patient** appears after three quiet minutes without disturbing the eel. Small weeds grow as you wait. Stroking the eel, startling him, or using the tank controls restarts the wait.
- **Most Gentle** appears after two minutes without clicking or tapping during a visit.

Waiting pauses while the aquarium tab is hidden. Each earned sticker appears below the tank. Drag it onto the blank paper below the props, or above the tank when there's room. Focus a sticker and use the arrow keys to move it on the paper. The site saves each sticker and its position in the current browser profile, since the aquarium has no player sign-in. The lab preview does not grant stickers.

## Tune the eel in the lab

Open `lab.html` on the same site as the aquarium. For a local copy with **Apply to aquarium** enabled, run this from the extracted folder and open [the local lab](http://localhost:8000/lab.html).

```sh
python3 -m http.server 8000
```

1. Adjust **Personality**, choose a stimulus such as **Pick up shell**, and change its five effects. Negative values lower a variable. A lasting input, such as dim light, has an effect per second. A one-time input, such as lifting the shell, has an effect each time it happens.
2. Choose **Try in preview** to test that stimulus. The lab shows all five internal variables and the weighted strength of each impulse. Faded bars are choices the eel cannot take at that moment.
3. Change **Behavioral weights** to make actions more or less competitive. Setting a weight to zero disables selection of that action. **Recovery rates** control how quickly each internal variable returns to its usual level.
4. **Save draft** keeps an experiment in this browser. **Reset draft** loads the original parameters in the lab. **Apply to aquarium** publishes the current configuration to the tank in this browser. To restore the aquarium defaults, reset the draft and apply it.

In **Food and cleaning**, tune hunger and droppings intervals, cleaning frequency and efficiency, appetite, and grumpiness. **Stimulus effects** includes hunger, dirty water, food entering water, and eating. Enter minutes and choose **Simulate absence** to advance the preview without touching the playable tank. **Reset preview tank condition** starts a clean preview at normal time. Apply saves care settings for future play in the current browser and keeps the existing tank condition.

The lab uses the same aquarium and engine. The preview has its own shell, water settings, drawings, and internal state. Use the stimulus controls to simulate humming or spoken phrases in the lab.

## Put it on GitHub Pages

1. Unzip the download. Place the files at the root of your repository, with `index.html`, `lab.html`, `assets`, and `js` at the top level. Include `.nojekyll`.
2. In **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/(root)`, and save.
3. Use the published HTTPS address for the aquarium and append `lab.html` for the tuning page.

## Project structure

| File or folder | What lives there |
| --- | --- |
| `index.html`, `style.css`, `assets/` | Aquarium, tools, and hand-drawn art |
| `js/behavior/engine.js` | Shared variable dynamics, cooldowns, and weighted choice |
| `js/behavior/eel-config.js` | The eel’s traits, stimulus effects, weights, and recovery defaults |
| `js/behavior/eel-mind.js` | Stimulus mapping, context, and competing impulses |
| `js/creatures/eel.js`, `js/creatures/eel-drawing.js` | Physical responses, routes, and artwork rendering |
| `js/creatures/shrimp.js`, `js/shrimp-scene.js` | Independent shrimp behavior and its sprite rendering |
| `js/aquarium.js`, `js/session.js` | Tank input, clock, and live-preview isolation |
| `js/lab.js`, `js/wall.js`, `js/sound.js` | Instruments and shell, glass ink, and audio |
| `js/behavior/care-model.js`, `js/care-scene.js`, `assets/care/` | Elapsed-time care simulation, food and cleaning scene, and jar and sucker fish art |
| `js/stickers.js`, `assets/stickers/` | Sticker goals, visible-tab timers, saved placement, and foil artwork |
| `lab.html`, `lab.css`, `js/developer-lab.js` | Developer lab interface |

The kernel receives variable names, stimulus strengths, and action scores. Keep future creatures’ preferences in their own data and behavior modules. Their rendering can consume decisions in the same way the eel’s rendering consumes them.

The eel poses share a **448 × 98** canvas and a stable head anchor. The rock art and occlusion mask both use **716 × 338**. Retain those alignments when replacing either set of drawings.

Each shrimp has a `tick` and `snapshot` interface and sends its pose and position to a drawing callback. Its current state and timing are local to that shrimp. The two shrimp sheets in `assets/shrimp/` use seven frames in a horizontal row: still, scoop, lift, mouth, antenna twitch, step, and swim. The book stack is `assets/books.webp`.
