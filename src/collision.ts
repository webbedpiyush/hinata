import { HIP_NODE, PIVOT_NODE, SPINE_NODES, type Gecko, bodyRadius } from "./gecko";
import { STATES } from "./behavior";

/** Nodes used as collision circles. Every other node is enough: neighbours overlap. */
const NODES: number[] = [];
for (let i = 0; i < SPINE_NODES - 1; i += 2) NODES.push(i);

/**
 * Extra space around each circle. The torso gets more, so there is room for
 * the splayed legs between two geckos lying side by side.
 */
const padding = (g: Gecko, i: number) => g.width * (i >= 3 && i <= HIP_NODE + 1 ? 0.9 : 0.35);

/** A resting gecko is harder to shove than a walking one, so walkers slide around sleepers. */
const mass = (g: Gecko) => (STATES[g.state].moving ? 1 : 2.5);

function shift(g: Gecko, dx: number, dy: number): void {
  g.pos.x += dx;
  g.pos.y += dy;
  for (const n of g.spine.nodes) {
    n.x += dx;
    n.y += dy;
  }
}

/**
 * Bodies are solid. After everyone has moved, find the deepest overlap
 * between each pair of geckos and push them apart along it, sharing the
 * correction by mass. A few passes settle crowded clusters.
 */
export function resolveCollisions(geckos: Gecko[], passes = 3): number {
  let worst = 0;
  for (let pass = 0; pass < passes; pass++) {
    worst = 0;
    for (let a = 0; a < geckos.length; a++) {
      const ga = geckos[a];
      for (let b = a + 1; b < geckos.length; b++) {
        const gb = geckos[b];
        const ca = ga.spine.nodes[PIVOT_NODE];
        const cb = gb.spine.nodes[PIVOT_NODE];
        const reach = (ga.length + gb.length) * 0.8;
        if (Math.abs(ca.x - cb.x) > reach || Math.abs(ca.y - cb.y) > reach) continue;

        let depth = 0;
        let nx = 0;
        let ny = 0;
        for (const i of NODES) {
          const p = ga.spine.nodes[i];
          const ra = bodyRadius(ga, i) + padding(ga, i);
          for (const j of NODES) {
            const q = gb.spine.nodes[j];
            const min = ra + bodyRadius(gb, j) + padding(gb, j);
            const dx = p.x - q.x;
            const dy = p.y - q.y;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min) continue;
            const d = Math.sqrt(d2);
            const overlap = min - d;
            if (overlap > depth) {
              depth = overlap;
              // Exactly coincident points: separate sideways from ga's heading.
              nx = d > 1e-6 ? dx / d : -Math.sin(ga.heading);
              ny = d > 1e-6 ? dy / d : Math.cos(ga.heading);
            }
          }
        }
        if (depth <= 0) continue;
        worst = Math.max(worst, depth);
        const ma = mass(ga);
        const mb = mass(gb);
        const sa = (depth * mb) / (ma + mb);
        const sb = (depth * ma) / (ma + mb);
        shift(ga, nx * sa, ny * sa);
        shift(gb, -nx * sb, -ny * sb);
      }
    }
    if (worst === 0) break;
  }
  return worst;
}

/** Deepest overlap of bare bodies (no padding) across all pairs. Used by tests. */
export function deepestBodyOverlap(geckos: Gecko[]): number {
  let worst = 0;
  for (let a = 0; a < geckos.length; a++)
    for (let b = a + 1; b < geckos.length; b++)
      for (const i of NODES)
        for (const j of NODES) {
          const p = geckos[a].spine.nodes[i];
          const q = geckos[b].spine.nodes[j];
          const min = bodyRadius(geckos[a], i) + bodyRadius(geckos[b], j);
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          worst = Math.max(worst, min - d);
        }
  return worst;
}
