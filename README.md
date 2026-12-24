# hinata

**hinata** (陽向, "a sunny spot") is a little patch of sun-warmed sandstone full
of procedurally animated geckos. It runs in your browser.

**Live: [hinata.piyushtiwari.engineer](https://hinata.piyushtiwari.engineer)**

The geckos bask in the dappled light, wander off when the shade reaches them,
dart and freeze, look around, flick their tongues and hunt the flies you
release. At night they wake up properly, their eyes catch the moonlight and the
fireflies come out.

![Geckos basking in dappled sunlight](docs/day.jpg)

None of it is pre-drawn animation. Each gecko is a chain of points (a spine)
steered by a few simple rules. Four legs plant their feet, step when the body
pulls too far away, and bend with inverse kinematics. The body, markings, eyes
and toes are drawn around that skeleton every frame. This is **procedural
animation**.

New to the idea? Read [How hinata works](docs/how-it-works.md).

![The same rock at night](docs/night.jpg)

It works on phones too. The rock takes the shape of your screen, so an
upright phone gets a tall rock instead of a cropped strip. Rotating
re-lays everything out.

<img src="docs/phone.jpg" alt="hinata on a phone, held upright" width="260" />

## Run

```bash
npm install
npm run dev
```

## Build and test

```bash
npm run build     # type-check and bundle into dist/
npm run preview   # serve the build
npm test          # simulation tests (spine, IK, gait, behaviour, hunting)
```

## Deploy

hinata is a static site served by [Cloudflare Workers](https://developers.cloudflare.com/workers/static-assets/)
on a custom domain. The configuration lives in `cloudflare.config.ts`.

```bash
npm install --global cf   # Cloudflare's CLI, once
cf auth login             # once
npm run deploy            # build and deploy
```

## Controls

| Input | What happens |
| --- | --- |
| Click or tap the rock | Release a fly. Nearby geckos will stalk it. |
| Click or tap a gecko | Spook it. It bolts. |
| `Space` | Startle every gecko away from the cursor. |
| `[` / `]` | Fewer or more geckos (1–16). |
| `N` | Toggle day and night. |
| `D` | Show the skeleton: spine, planted (green) and stepping (red) feet, state. |
| `H` | Hide the interface. |
| `R` | Reset the rock. |

On a touch screen, use the buttons in the panel. The arrow folds the panel
down to a small title.

## Tune

- `src/config.ts` sets world size, simulation rate and gecko counts.
- `src/gecko.ts` sets each gecko's size, speed and personality ranges.
- `src/behavior.ts` holds the state table and transition odds.
- `src/legs.ts` controls stride, step timing and the gait rules.
- `src/appearance.ts` defines the colour morphs and markings.

## Credits

Inspired by [nagomi](https://github.com/msk1039/nagomi) and
[oddly-alive](https://github.com/msk1039/oddly-alive), procedural koi by
msk1039. hinata is an original implementation with a different animal: walking
introduces legs, gait and IK on top of the follow-the-leader spine.

## License

[MIT](LICENSE)
