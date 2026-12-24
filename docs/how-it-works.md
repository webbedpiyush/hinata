# How hinata works

hinata draws geckos that are not videos, sprites or keyframed clips. The
program decides what each gecko wants to do, moves its body to do it, and then
draws the result. It does all of this many times a second. This guide explains
each layer from first principles.

You need basic programming knowledge. You do not need graphics or physics
experience.

## Procedural animation in one paragraph

Traditional animation stores poses ahead of time and plays them back.
Procedural animation computes the pose while the program runs, from rules,
state and input. hinata stores no gecko frames at all. It computes the
direction, speed, spine curve, leg positions, head turn, tail curl and blinks
on every frame. Because the inputs never repeat exactly, the motion never
loops.

## The pipeline

```text
BEHAVIOUR              LOCOMOTION                  BODY                     DRAWING
pick a state      ->   steer + turn + speed   ->   spine follows snout ->   outline, legs, toes,
notice flies           pivot about the torso       legs plant and step      markings, eyes, tongue,
flee threats           gait sway                   two-bone IK              light, shade, night
```

| Layer | Question it answers | Files |
| --- | --- | --- |
| Behaviour | What does the gecko want? | `behavior.ts`, `colony.ts` |
| Locomotion | How does the snout move? | `colony.ts` |
| Body | Where is every part of the body? | `spine.ts`, `legs.ts`, `ik.ts` |
| Drawing | What pixels show that pose? | `gecko-renderer.ts`, `rock.ts`, `scene.ts`, `night.ts` |

## World, time and determinism

- The world takes the **shape of the screen** (`fitWorld` in `config.ts`).
  On a 16:9 desktop it is `480 × 270` units. On a phone held upright it is
  tall, about `242 × 523`, so the whole rock is visible instead of a cropped
  strip. The short side shows 270 units on large screens and a little less
  on phones, so geckos stay a comfortable size under a thumb.
- Rotating the phone or resizing the window reshapes the world. The rock is
  re-baked, the sunlight patches are spread out again, and every gecko and
  fly moves to the same relative place with its body intact
  (`Colony.relayout`).
- The world is drawn into a buffer at twice its size and scaled to the
  window with nearest-neighbour filtering, which gives the crisp pixel look
  (`view.ts`).
- The simulation runs at a fixed **120 updates per second** (`loop.ts`). Each
  displayed frame runs as many fixed steps as the real elapsed time needs. A
  slow display and a fast display therefore produce the same motion.
- Every gecko owns a seeded `xorshift32` random generator (`math.ts`). A reset
  rebuilds exactly the same colony. The tests rely on this.

## 1. Behaviour: a small state machine

Each gecko is always in one state. When the state's timer runs out, it picks
the next one with weighted odds.

| State | Moves? | Duration | What you see |
| --- | --- | --- | --- |
| `bask` | no | 3.5–10 s | Lies still in the sun, tail curled, the odd head turn. |
| `look` | no | 1–2.8 s | Snaps its head left and right. |
| `freeze` | no | 0.35–1.6 s | Stops dead. Lizards do this after a dash. |
| `stroll` | yes | 1.6–4.5 s | Walks, wandering or heading for warmth. |
| `dart` | yes | 0.22–0.55 s | A sudden dash in a new-ish direction. |
| `flee` | yes | 0.45–0.9 s | Bolts away from a threat. |
| `stalk` | yes | hunting | Creeps toward a fly, head locked on. |
| `lunge` | yes | 0.18–0.28 s | The strike. |

Natural transitions:

| From | To (relative odds) |
| --- | --- |
| `bask` | stroll 55, look 35, dart 10 |
| `look` | stroll 50, bask 30, dart 20 |
| `freeze` | look 40, stroll 40, dart 20 |
| `stroll` | freeze 30, dart 20, look 20, bask 20, stroll 10 |
| `dart`, `flee`, `lunge` | freeze |

The odds are not fixed. They change with **warmth** and **time of day**:

```text
warmth = sunlight × (1 − night)
bask  odds × (0.3 + 2.4·warmth) × (1 − 0.6·night)
stroll odds × (1.6 − warmth)    × (1 + 0.8·night)
```

Geckos are cold-blooded, so a gecko in a sunny patch tends to stay. A gecko
in the shade tends to leave, and when it strolls it first samples a dozen
nearby points and walks to the best one (`findSunnySpot`). A spot's score is
its warmth minus how crowded it is, so geckos spread out over the sunny
patches instead of all piling into the same one. Most geckos are nocturnal,
so at night they bask less and roam more.

### Sunlight

`sunlight.ts` models light through a canopy as eight soft patches. Each patch
drifts on two slow sine waves, so the warm spots slide across the rock over
minutes. The same field drives behaviour, through `sunAt(point)`, and drawing,
through the dappled shade overlay. When a gecko looks like it is chasing the
sun, it is.

## 2. Locomotion: steering the snout

Only the snout is steered. Everything else follows it.

### Steering vector

Moving states add up several intentions and normalise the sum:

```text
s = 1.0·forward
  + 0.7·wander
  + 3.6·personalSpace
  + 4.5·edgeAvoidance
  + 1.8·goal            (sunny spot)
  + 3 or 8·prey         (stalk or lunge)
  + 3.0·awayFromThreat  (flee)
```

- **Wander** is the current heading plus two slow sines at unrelated rates,
  so the path curves smoothly and never repeats quickly.
- **Personal space** checks the snout, shoulders, hips and a point just
  ahead of the snout against other geckos' spines. It pushes away from
  anything closer than `4.2 × width`, so a gecko turns aside before it walks
  into someone.
- **Edge avoidance** ramps up inside a 30-unit margin of the visible rock. On
  a phone, where part of the world is cropped, the margin follows the visible
  area.

### Turning

The gecko does not snap to the desired heading. A damped spring turns it:

```text
error  = wrap(desired − heading)
ω     += (error · turnStrength · k − ω · damping) · dt
heading += ω · dt
```

`k`, `damping` and the turn-rate limit change per state. A dart or a lunge
turns hard, a stalk turns gently. Big errors also cut the target speed, so a
gecko slows down to turn sharply instead of drifting wide.

### Turning on the spot

A follow-the-leader body has a problem: if the snout turns while standing
still, the body swings around the snout and folds up. Real lizards shuffle
their feet and rotate about the middle of the torso. hinata does the same. At
low speed, each heading change also rotates the snout around spine node 7:

```text
shuffle = 1 − clamp(speed / strollSpeed, 0, 1)
snout   = rotate(snout, around = node7, angle = Δheading · shuffle)
```

### Speed

Speed eases toward the state's target speed with a frame-rate independent
exponential:

```text
v ← v + (target − v)·(1 − e^(−rate·dt))
```

A freeze uses a very high rate (22/s), which gives the abrupt lizard stop. A
stroll uses a low one (3.2/s), which gives a lazy start.

### The walking sway

Lizards walk with a side-to-side S-curve. hinata keeps a **gait phase** that
advances with distance travelled (one cycle per stride, `0.42 × body length`).
The snout moves along `heading + 0.24·sin(gaitPhase)`. The spine turns that
wobble into a wave that travels down the body to the tail.

## 3. The body

### Spine

`spine.ts` holds 24 points from snout (0) to tail tip (23). Node 4 is the
shoulders and node 10 is the hips. After the snout moves, each node is placed
behind the one in front of it:

1. **Distance constraint.** Keep exactly `length / 23` from the previous node.
2. **Angle constraint.** Never bend more than a per-joint limit relative to
   the previous segment: 0.22 rad in the neck, 0.15 in the torso, 0.24 in the
   tail. Without this the tail could fold back through the body.
3. **Stiffness.** Head and torso nodes snap fully into place. Tail nodes only
   move part of the way each step, down to 45 % at the tip. They lag behind
   and swing through turns, which gives follow-through.

### Solid bodies

Steering only changes where a gecko wants to go. It cannot stop a walker
from bumping into a gecko that is basking and not steering at all. So after
every step `collision.ts` treats each body as a row of circles along the
spine, one every other node. Each circle's radius is the body half-width plus
some padding. The torso gets extra padding, which leaves room for the splayed
legs.

For each pair of nearby geckos it finds the deepest overlap and pushes the
two apart along it. The push is shared by mass: a resting gecko counts as
2.5× heavier than a walking one, so walkers slide around sleepers instead of
shoving them across the rock. Three passes settle crowded clusters. The whole
gecko moves as one (snout and every spine node), and planted feet stay where
they are, then step to catch up.

With 16 geckos crowding a fly for a minute, the bodies never overlap.
Without this pass they overlapped in about three samples out of four.

### Legs

`legs.ts` gives each gecko four legs: front-left, front-right, hind-left and
hind-right. Each leg has:

- a **root** on the side of the body at the shoulder or hip node,
- a **rest position** where the foot would sit if the gecko stood still. It is
  sprawled out sideways, front feet slightly forward and hind feet slightly
  back.
- a **foot** position in the world.

Planted feet do not move. That one rule removes all foot sliding. Each step:

1. If the planted foot is farther than a threshold from its rest position,
   the leg wants to step. The threshold is `0.55 × reach` when walking and
   `0.22 × reach` when standing, so feet tidy themselves up when the gecko
   stops.
2. **Gait rule.** A leg may only lift if the other leg on the same girdle
   and the other leg on the same side are both planted. With four legs this
   forces diagonal pairs (front-left with hind-right) to alternate: a
   **trot**, the gait lizards use. Nothing in the code names the gait. It
   emerges from the rule.
3. A stepping foot eases from where it was to the rest position plus a lead
   (`velocity × 0.6 × stepDuration`), so it lands where the body is going.
   Step duration scales with speed: slow, deliberate steps when strolling and
   a blur of feet in a dash.
4. If a foot ever gets more than 1.1 × reach behind, it steps anyway. This
   keeps a gecko intact through a sudden flee.

### Two-bone IK

Given the root, the foot and two bone lengths, `ik.ts` finds the elbow or
knee with the law of cosines:

```text
d     = |foot − root|          (clamped to what the bones can reach)
cos A = (upper² + d² − lower²) / (2·upper·d)
knee  = root + rotate(direction to foot, ±A) · upper
```

Two knees solve the triangle, one on each side. Lizard limbs fold a
particular way: front elbows point backward, hind knees point forward, and
both splay outward. The solver picks the solution that points along that
bend direction.

## 4. Hunting

When you release a fly (`flies.ts`), it buzzes in loops around a home point,
lands now and then, and leaves after about 20 seconds.

1. **Notice.** A gecko that is not full and sees a fly within 120 units waits
   a short reaction delay. Twitchy geckos react faster. Then it locks on.
2. **Stalk.** It alternates creeping and freezing, like a cat. Its head turns
   to track the fly. Its tail tip twitches: a fast sine on the last tail
   joints, blended in as hunting starts.
3. **Lunge.** When the fly is within striking range (wider if the fly has
   landed) and the gecko faces it, the gecko lunges and flicks its tongue.
4. **Catch or miss.** On contact the catch chance is 90 % for a landed fly
   and 55 % for a flying one. A catch shows a sparkle and makes the gecko
   full for 6–12 s. A miss scares the fly a short hop away.

Several geckos can chase the same fly. The quickest one wins.

## 5. Drawing

`gecko-renderer.ts` rebuilds each gecko from its skeleton every frame.

1. **Display pose.** The simulated spine plus purely visual motion: the head
   turned on the neck (`headYaw`), the slow curl of a resting tail, and the
   hunting tail twitch.
2. **Outline.** Each node gets a half-width from a profile curve: broad
   rounded head, narrow neck, plump torso, and a thick tail base that tapers to
   a point. Offsetting left and right along the body normal gives two edges.
   Quadratic curves join them into one smooth silhouette with a rounded snout.
3. **Legs and toes.** Thick round-capped strokes from root to knee to foot,
   outlined. Five toes fan around the lower-leg direction. Each toe has a
   round pad, the signature gecko foot. Toes curl in while the foot is lifted.
4. **Markings** live in body space as `(u along the body, v across it)`.
   Each frame they map onto the current pose, so spots and bands bend with
   the gecko. There are five morphs (leopard, day gecko, tokay, crested,
   sand), each with its own palette and pattern generator.
5. **Eyes** bulge at the sides of the head with a vertical slit pupil. They
   blink by squashing vertically. At night the same positions get a soft
   glow (eyeshine).
6. **Shadows** are the same silhouette offset down and to the right. A
   lifted foot casts its shadow farther away, which sells the step.

### The scene

- `rock.ts` paints the sandstone **once** into an offscreen canvas:
  1. **Relief.** A height map is built from three bands of fractal value
     noise (`noise.ts`): broad swells, medium bumps and fine grain. Each
     pixel's surface normal comes from the height slope and is lit from the
     top-left (Lambert shading). The contrast is kept low on purpose: the
     geckos, not the rock, are the subject.
  2. **Material.** Colour follows the same height. Wind-blown sand settles
     in the deepest hollows, iron-rich layers streak the stone red, and dark
     weathering patches sit on exposed ground.
  3. **Detail.** Random-walk cracks are drawn as grooves: a soft shadowed
     trough, a lit lip on the side facing the light, and a dark gap. Moss and
     small grass tufts grow from the cracks. Lichen grows as lobed rosettes
     with a paler rim and tiny fruiting dots. Stones are shaded and cast
     shadows away from the light. Fallen leaves with veins and twigs lie on
     top, and a soft vignette frames everything.

  The amount of detail scales with the world's area, so a phone's rock is as
  rich as a desktop's. The bake takes about 130 ms.
- **Dappled light.** Every frame a shade layer fills the rock, then light
  holes are cut out of it. Each sun patch is a cluster of overlapping flecks
  that shimmer slightly faster than the patch drifts, like leaves rustling.
  The shade is drawn over the geckos too, so they darken as they walk into
  shadow and glow when they step into the sun.
- **Night.** `night.ts` multiplies the scene toward moonlit blue, adds a soft
  moon glow, draws drifting fireflies that blink in uneven pulses, and turns
  the flies into pale moths.

## Performance

- At most 16 geckos, each with 24 spine nodes and 4 legs.
- Personal space and collisions are `O(n²)` over pairs of geckos. A cheap
  bounding check skips pairs that are far apart. Only nearby pairs compare
  their 12 × 12 body circles. A minute of simulation with 16 geckos runs in
  about 1.5 s of CPU. For hundreds of geckos, use a spatial grid.
- Draw scratch arrays are reused, and the rock is a single `drawImage`. It
  is only re-baked when the world changes shape, after the resize settles.

## Changing things

| Goal | Where | What to edit |
| --- | --- | --- |
| Bigger or faster geckos | `gecko.ts` | `length`, `strollSpeed`, `dartSpeed` |
| Lazier or busier geckos | `behavior.ts` | `STATES` durations, `NATURAL_NEXT` odds |
| Bendier body | `gecko.ts` | `maxBend`, `stiffness` |
| Personal space | `collision.ts`, `colony.ts` | `padding`, `mass`, avoidance radius |
| Longer stride, different gait | `legs.ts` | thresholds, `BLOCKERS`, `restPosition` |
| New colour morph | `appearance.ts` | add to `PALETTES` and the pattern switch |
| Body shape (drawn and collision) | `gecko.ts` | `PROFILE_KEYS` |
| More or less sun | `sunlight.ts` | patch count, radius, drift |
| Rock look | `rock.ts` | palette, `relief`, detail counts |
| World size on phones | `config.ts` | `fitWorld` |

## Summary

A state machine decides what each gecko wants. Steering blends that wish with
personal space, edges, warmth and prey. A damped turn and an eased speed move
the snout. A constrained spine drags the body after it. Planted feet step in
diagonal pairs, and IK bends the legs to reach them. The renderer wraps skin,
markings, eyes and toes around that skeleton, then the light falls on it.

Each rule is small. Together they make the geckos look alive.
