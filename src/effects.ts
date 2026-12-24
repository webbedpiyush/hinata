import { type Vec2, Rng, TAU } from "./math";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
  color: string;
}

interface Ring {
  x: number;
  y: number;
  age: number;
  life: number;
  radius: number;
  color: string;
}

/** Small, short-lived visual effects: dust puffs, catch sparkles, tap rings. */
export class Effects {
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private rng = new Rng(0xeffec7);

  dust(at: Vec2, count = 8): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, TAU);
      const s = this.rng.range(8, 26);
      this.particles.push({ x: at.x, y: at.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: this.rng.range(0.35, 0.7), age: 0, size: this.rng.range(0.6, 1.4), color: "rgba(240, 212, 168," });
    }
  }

  sparkle(at: Vec2): void {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + this.rng.range(-0.2, 0.2);
      this.particles.push({ x: at.x, y: at.y, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30, life: 0.3, age: 0, size: 0.8, color: "rgba(255, 246, 200," });
    }
    this.ring(at, 7, "rgba(255, 246, 200,");
  }

  ring(at: Vec2, radius = 10, color = "rgba(255, 240, 210,"): void {
    this.rings.push({ x: at.x, y: at.y, age: 0, life: 0.55, radius, color });
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-5 * dt);
      p.vy *= Math.exp(-5 * dt);
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.life);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.fillStyle = `${p.color}${(1 - p.age / p.life) * 0.8})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    }
    for (const r of this.rings) {
      const t = r.age / r.life;
      ctx.strokeStyle = `${r.color}${(1 - t) * 0.7})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * (0.3 + t * 0.9), 0, TAU);
      ctx.stroke();
    }
  }
}
