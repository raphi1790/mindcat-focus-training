import type { Page } from 'playwright-core';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ArrowKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

const GRID = 50;
const CELL = 100 / GRID;

function cellCenter(gx: number, gy: number): Vec2 {
  return { x: (gx + 0.5) * CELL, y: (gy + 0.5) * CELL };
}

function toGrid(v: number): number {
  return Math.max(0, Math.min(GRID - 1, Math.floor(v / CELL)));
}

function pointNearRect(p: Vec2, r: Rect, margin: number): boolean {
  const cx = Math.max(r.x, Math.min(p.x, r.x + r.width));
  const cy = Math.max(r.y, Math.min(p.y, r.y + r.height));
  return Math.hypot(p.x - cx, p.y - cy) < margin;
}

function buildBlockedGrid(obstacles: readonly Rect[], margin: number): Uint8Array {
  const blocked = new Uint8Array(GRID * GRID);
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const c = cellCenter(gx, gy);
      if (obstacles.some((r) => pointNearRect(c, r, margin))) {
        blocked[gy * GRID + gx] = 1;
      }
    }
  }
  return blocked;
}

const DIRS_4: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const DIRS_8: readonly [number, number][] = [
  ...DIRS_4,
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * Berechnet per Grid-BFS einen kollisionsfreien Weg in Arena-Prozentkoordinaten
 * (`0..100`) von `start` zu einer Zielbedingung (`isGoal`).
 */
export function findArenaPath(params: {
  start: Vec2;
  obstacles: readonly Rect[];
  margin: number;
  isGoal: (p: Vec2) => boolean;
  diagonal?: boolean;
}): Vec2[] {
  const blocked = buildBlockedGrid(params.obstacles, params.margin);
  const startIdx = toGrid(params.start.y) * GRID + toGrid(params.start.x);
  blocked[startIdx] = 0;

  const parent = new Int32Array(GRID * GRID).fill(-1);
  const visited = new Uint8Array(GRID * GRID);
  const queue: number[] = [startIdx];
  visited[startIdx] = 1;
  const dirs = params.diagonal ? DIRS_8 : DIRS_4;

  let foundIdx = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    const gx = cur % GRID;
    const gy = Math.floor(cur / GRID);
    if (params.isGoal(cellCenter(gx, gy))) {
      foundIdx = cur;
      break;
    }
    for (const [dx, dy] of dirs) {
      const nx = gx + dx;
      const ny = gy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const nIdx = ny * GRID + nx;
      if (visited[nIdx] || blocked[nIdx]) continue;
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue.push(nIdx);
    }
  }

  if (foundIdx === -1) return [];
  const path: Vec2[] = [];
  for (let cur = foundIdx; cur !== -1 && cur !== startIdx; cur = parent[cur]!) {
    path.push(cellCenter(cur % GRID, Math.floor(cur / GRID)));
  }
  path.reverse();
  return path;
}

/** Wählt den nächsten Wegpunkt mit kleinem Lookahead für flüssige Steuerung. */
export function pickWaypoint(pos: Vec2, path: readonly Vec2[], lookahead: number = 3): Vec2 | null {
  if (path.length === 0) return null;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < path.length; i++) {
    const d = Math.hypot(path[i]!.x - pos.x, path[i]!.y - pos.y);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return path[Math.min(path.length - 1, bestIdx + lookahead)] ?? null;
}

/** Hält Pfeiltasten für echte kontinuierliche Bewegung ohne redundante Events. */
export class KeySteerer {
  private readonly held = new Set<ArrowKey>();
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async steerToward(from: Vec2, to: Vec2, deadzone: number = 1.6): Promise<void> {
    const desired = new Set<ArrowKey>();
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx > deadzone) desired.add('ArrowRight');
    else if (dx < -deadzone) desired.add('ArrowLeft');
    if (dy > deadzone) desired.add('ArrowDown');
    else if (dy < -deadzone) desired.add('ArrowUp');

    for (const key of this.held) {
      if (!desired.has(key)) {
        await this.page.keyboard.up(key);
        this.held.delete(key);
      }
    }
    for (const key of desired) {
      if (!this.held.has(key)) {
        await this.page.keyboard.down(key);
        this.held.add(key);
      }
    }
  }

  async releaseAll(): Promise<void> {
    for (const key of this.held) {
      await this.page.keyboard.up(key);
    }
    this.held.clear();
  }
}
