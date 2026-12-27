import { Place, SiteContent } from './types';

type P = [number, number];
export interface Pose {
  /** The tail of the vehicle. */
  x: number;
  y: number;
  /** Degrees clockwise from facing right. */
  turn: number;
}
/** A drawn movement. `at` takes 0 to 1. */
export interface Drive {
  ms: number;
  at: (t: number) => Pose;
}
export const TURN: Record<Place['heading'], number> = { E: 0, S: 90, W: 180, N: 270 };
export const STEP: Record<Place['heading'], P> = { E: [1, 0], S: [0, 1], W: [-1, 0], N: [0, -1] };

const key = (p: P) => `${p[0]},${p[1]}`;
const far = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const unit = (a: P, b: P): P => [(b[0] - a[0]) / (far(a, b) || 1), (b[1] - a[1]) / (far(a, b) || 1)];
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1];
const on = (p: P, a: P, b: P) => Math.abs(far(a, p) + far(p, b) - far(a, b)) < 0.01;

const networks = new WeakMap<SiteContent, Map<string, P[]>>();

/** Every way a vehicle can be driven on the plan, split wherever two ways meet. Worked out once for each site. */
function network(content: SiteContent): Map<string, P[]> {
  const known = networks.get(content);
  if (known) return known;
  const { yard, places } = content;
  const lines = [...yard.lanes, ...places.map((p) => [yard.entrance.at(-1)!, ...p.route]), yard.entrance, yard.exit];
  const points = [...new Map(lines.flat().map((p) => [key(p), p])).values()];
  const links = new Map<string, P[]>(points.map((p) => [key(p), []]));
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const along = points.filter((p) => on(p, a, b)).sort((p, q) => far(a, p) - far(a, q));
      for (let j = 1; j < along.length; j++) {
        links.get(key(along[j - 1]))!.push(along[j]);
        links.get(key(along[j]))!.push(along[j - 1]);
      }
    }
  }
  networks.set(content, links);
  return links;
}

/** The shortest way that never turns a vehicle round on the spot. `done` says when it has arrived. */
function way(links: Map<string, P[]>, tail: P, facing: P, done: (at: P, dir: P) => boolean): P[] | undefined {
  // Pull forward to the first point ahead.
  const first = [...links.keys()].map((k) => k.split(',').map(Number) as P).filter((p) => far(tail, p) > 0 && dot(unit(tail, p), facing) > 0.999).sort((a, b) => far(tail, a) - far(tail, b))[0];
  if (!first) return undefined;
  const open = [{ at: first, dir: facing, cost: 0, path: [tail, first] }];
  const seen = new Set<string>();
  while (open.length) {
    open.sort((a, b) => a.cost - b.cost);
    const n = open.shift()!;
    const id = `${key(n.at)}|${n.dir.map((v) => v.toFixed(2))}`;
    if (seen.has(id)) continue;
    seen.add(id);
    if (done(n.at, n.dir)) return n.path;
    for (const next of links.get(key(n.at)) ?? []) {
      const dir = unit(n.at, next);
      if (far(n.at, next) && dot(dir, n.dir) > -0.9) open.push({ at: next, dir, cost: n.cost + far(n.at, next), path: [...n.path, next] });
    }
  }
  return undefined;
}

function along(path: P[]) {
  const sums = path.map((_, i) => path.slice(1, i + 1).reduce((t, p, j) => t + far(path[j], p), 0));
  const total = sums.at(-1)!;
  const at = (s: number): P => {
    const d = Math.max(0, Math.min(total, s));
    const i = Math.max(1, sums.findIndex((v) => v >= d));
    const u = unit(path[i - 1], path[i]);
    return [path[i - 1][0] + u[0] * (d - sums[i - 1]), path[i - 1][1] + u[1] * (d - sums[i - 1])];
  };
  return { total, at };
}
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const pose = (tail: P, front: P): Pose => ({ x: tail[0], y: tail[1], turn: (Math.atan2(front[1] - tail[1], front[0] - tail[0]) * 180) / Math.PI });

/**
 * How a vehicle would be driven from where it is drawn to its new place. Bays that face the way in are reversed into.
 * It is a picture of the instruction, so the officer sees what changed. Nothing is tracked.
 */
export function driveTo(content: SiteContent, from: Pose, length: number, to: { place?: Place; end: Pose } | 'EXIT'): Drive | undefined {
  const links = network(content);
  const rad = (from.turn * Math.PI) / 180;
  const facing: P = [Math.round(Math.cos(rad)), Math.round(Math.sin(rad))];
  const tail: P = [from.x, from.y];
  let forward: P[] | undefined;
  let back: P[] = [];
  if (to === 'EXIT') {
    const gone = content.yard.exit.at(-1)!;
    forward = way(links, tail, facing, (at) => key(at) === key(gone));
  } else {
    const { place, end } = to;
    const h = (end.turn * Math.PI) / 180;
    const heading: P = [Math.round(Math.cos(h)), Math.round(Math.sin(h))];
    const parked: P = [end.x, end.y];
    const front: P = [end.x + heading[0] * length, end.y + heading[1] * length];
    if (!place) {
      // Waiting at the gate: straight along the road.
      forward = [tail, front];
    } else {
      const last = place.route.at(-1)!;
      const turnIn = place.route.at(-2)!;
      const reverses = dot(unit(turnIn, last), heading) < -0.9;
      if (reverses) {
        forward = way(links, tail, facing, (at, dir) => key(at) === key(turnIn) && Math.abs(dot(dir, heading)) < 0.1);
        if (forward) {
          const dir = unit(forward.at(-2)!, turnIn);
          const past: P = [turnIn[0] + dir[0] * length, turnIn[1] + dir[1] * length];
          forward = [...forward, past];
          back = [past, turnIn, parked];
        }
      } else {
        forward = way(links, tail, facing, (at, dir) => key(at) === key(last) && dot(dir, heading) > 0.9);
        if (forward) forward = [...forward, front];
      }
    }
  }
  if (!forward) return undefined;
  const f = along(forward);
  const b = back.length ? along(back) : undefined;
  const ahead = Math.max(0, f.total - length);
  const behind = b ? b.total - length : 0;
  const share = ahead / (ahead + behind * 1.8 || 1);
  const end = to === 'EXIT' ? undefined : to.end;
  return {
    ms: Math.max(1100, Math.min(4600, (ahead + behind * 1.8) * 4)),
    at(t) {
      if (t >= 1 && end) return end;
      let now: Pose;
      if (t < share || !b) {
        const s = ease(share ? Math.min(1, t / share) : 1) * ahead;
        now = pose(f.at(s), f.at(s + length));
      } else {
        const s = ease((t - share) / (1 - share)) * behind;
        now = pose(b.at(s + length), b.at(s));
      }
      if (!end || t < 0.88) return now;
      // Settle exactly onto the parked position.
      const k = (t - 0.88) / 0.12;
      const swing = ((end.turn - now.turn + 540) % 360) - 180;
      return { x: now.x + (end.x - now.x) * k, y: now.y + (end.y - now.y) * k, turn: now.turn + swing * k };
    },
  };
}
