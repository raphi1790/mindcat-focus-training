import type { ExerciseId } from '../data/schema';
import type { Rng } from '../platform/rng';
import { createTrialRng } from '../platform/rng';
import type { TrialOutcome, TrialResultKind } from '../training/engine';
import {
  CAT_MAX_X,
  CAT_MIN_X,
  pickDuckTrajectory,
  travelMsForLevel,
  catchWindowMsForLevel,
} from '../training/exercises/anticipation/anticipationEngine';
import {
  CAT_SPEED as CHASE_CAT_SPEED,
  CHASE_CENTER,
  checkChaseOverlap,
  chooseUmbrellaDirection,
  spawnUmbrellaPos,
  stepUmbrellaContinuous,
  timeLimitForLevel,
} from '../training/exercises/chase/collision';
import { generateFarmerTrial } from '../training/exercises/farmer/generator';
import { LEVEL_MAPS, getMazeArenaLayout } from '../training/exercises/maze/maps';
import { generateNumberTrial } from '../training/exercises/number/generator';
import { generateStroopTrial } from '../training/exercises/numberStroop/generator';
import { getSideLayout } from '../training/exercises/side/maps';
import { clampPos, type Rect, type Vec2 } from '../training/shared/arenaMath';
import {
  createDualPathRecorder,
  createPointPathRecorder,
  createScalarPathRecorder,
} from '../training/shared/pathRecorder';
import {
  generateDiscriminationTrial,
  getDiscriminationDifficulty,
} from '../training/shared/portraits';

/**
 * Erzeugt für einen simulierten Trainingstrial den echten deterministischen
 * Stimulus (über exakt dasselbe `createTrialRng(exerciseSeed, trialIndex)`-Schema
 * wie die Live-Übungen) sowie ein kompaktes, Replay-fähiges `rawEvent` inkl.
 * quantisierter Bewegungspfade für Arena-Übungen.
 */

export interface SimulatedTrialOutput {
  outcome: TrialOutcome;
  rawEvent: Record<string, unknown>;
  extraEvents?: Record<string, unknown>[];
  nextCatX?: number;
}

function drawResult(respRng: Rng, accuracy: number, allowMissed = true): TrialResultKind {
  const roll = respRng.next();
  if (roll < accuracy) return 'correct';
  if (!allowMissed || roll < accuracy + (1 - accuracy) * 0.72) return 'error';
  return 'missed';
}

function rectCenter(r: Rect): Vec2 {
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

function sampleLinearPath(start: Vec2, end: Vec2, durationMs: number, wobbleAmp: number, respRng: Rng) {
  const rec = createPointPathRecorder(220, 20);
  rec.reset(start);
  const steps = Math.max(4, Math.min(12, Math.round(durationMs / 220)));
  const dt = durationMs / steps;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const wobble = Math.sin(t * Math.PI) * wobbleAmp * (respRng.next() - 0.5) * 2;
    const p = clampPos(
      {
        x: start.x + (end.x - start.x) * t + wobble,
        y: start.y + (end.y - start.y) * t + wobble * 0.6,
      },
      4,
      96,
    );
    rec.sample(dt, p);
  }
  return rec.finish(end);
}

function findMazeGridPath(level: number): { x: number; y: number }[] {
  const map = LEVEL_MAPS[level] ?? LEVEL_MAPS[1]!;
  const size = map.length;
  let start = { x: 1, y: 1 };
  let goal = { x: size - 2, y: size - 2 };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < (map[y]?.length ?? 0); x++) {
      if (map[y]?.[x] === 3) start = { x, y };
      if (map[y]?.[x] === 2) goal = { x, y };
    }
  }
  const key = (p: { x: number; y: number }) => `${p.x},${p.y}`;
  const queue: { x: number; y: number }[] = [start];
  const prev = new Map<string, { x: number; y: number } | null>([[key(start), null]]);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.x === goal.x && cur.y === goal.y) break;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (ny < 0 || ny >= size || nx < 0 || nx >= size || map[ny]?.[nx] === 1) continue;
      const nk = `${nx},${ny}`;
      if (prev.has(nk)) continue;
      prev.set(nk, cur);
      queue.push({ x: nx, y: ny });
    }
  }

  const path: { x: number; y: number }[] = [];
  let cursor: { x: number; y: number } | null = goal;
  while (cursor) {
    path.push(cursor);
    cursor = prev.get(key(cursor)) ?? null;
  }
  return path.reverse();
}

function simulateSideTrial(
  level: number,
  trialIndex: number,
  respRng: Rng,
  accuracy: number,
  ts: number,
): SimulatedTrialOutput {
  const layout = getSideLayout(level);
  const result = drawResult(respRng, accuracy, false);
  const hit: 'grass' | 'mud' | 'puddle' =
    result === 'correct'
      ? 'grass'
      : layout.puddles.length > 0 && respRng.next() < 0.45
        ? 'puddle'
        : 'mud';
  const pool =
    hit === 'grass' ? layout.grass : hit === 'puddle' ? layout.puddles : layout.mud.length > 0 ? layout.mud : layout.grass;
  const targetRect = respRng.pick(pool);
  const target = rectCenter(targetRect);
  const dist = Math.hypot(target.x - layout.start.x, target.y - layout.start.y);
  const durationMs = Math.round((dist / 45) * 1000 + respRng.next() * 350);
  const recorded = sampleLinearPath(layout.start, target, durationMs, 4, respRng);

  return {
    outcome: { result: hit === 'grass' ? 'correct' : 'error' },
    rawEvent: {
      trialIndex,
      level,
      result: hit === 'grass' ? 'correct' : 'error',
      ts,
      hit,
      x: Math.round(target.x),
      y: Math.round(target.y),
      catPath: recorded.catPath,
      durationMs: recorded.durationMs,
    },
  };
}

function simulateChaseTrial(
  trialRng: Rng,
  respRng: Rng,
  level: number,
  trialIndex: number,
  accuracy: number,
  ts: number,
): SimulatedTrialOutput {
  const limitMs = timeLimitForLevel(level);
  const willCatch = respRng.next() < accuracy;
  let catPos: Vec2 = { ...CHASE_CENTER };
  let targetPos = spawnUmbrellaPos(catPos, trialRng);
  let targetVel = chooseUmbrellaDirection(targetPos, catPos, level, trialRng);
  let turnTimer = 0;

  const rec = createDualPathRecorder(220, 22);
  rec.reset(catPos, targetPos);
  const stepMs = 200;
  let elapsed = 0;
  let caught = false;
  // Bei simuliertem Miss läuft die Katze langsamer / ungenauer hinterher.
  const speedScale = willCatch ? 0.92 + respRng.next() * 0.14 : 0.42 + respRng.next() * 0.15;

  while (elapsed < limitMs) {
    const dt = Math.min(stepMs, limitMs - elapsed);
    const dx = targetPos.x - catPos.x;
    const dy = targetPos.y - catPos.y;
    const len = Math.hypot(dx, dy) || 1;
    const step = (CHASE_CAT_SPEED * speedScale * dt) / 1000;
    catPos = clampPos({ x: catPos.x + (dx / len) * step, y: catPos.y + (dy / len) * step }, 4.5, 95.5);

    const nextUmbrella = stepUmbrellaContinuous(targetPos, targetVel, catPos, level, dt, turnTimer, trialRng);
    targetPos = nextUmbrella.pos;
    targetVel = nextUmbrella.vel;
    turnTimer = nextUmbrella.turnTimerMs;
    elapsed += dt;
    rec.sample(dt, catPos, targetPos);

    if (willCatch && checkChaseOverlap(catPos, targetPos)) {
      caught = true;
      break;
    }
  }

  const recorded = rec.finish(catPos, targetPos);
  const result: TrialResultKind = caught ? 'correct' : 'missed';
  return {
    outcome: { result },
    rawEvent: {
      trialIndex,
      level,
      result,
      ts,
      remainingMs: Math.max(0, Math.round(limitMs - elapsed)),
      limitMs,
      catPath: recorded.catPath,
      targetPath: recorded.targetPath,
      durationMs: recorded.durationMs,
    },
  };
}

function simulateMazeTrial(
  respRng: Rng,
  level: number,
  trialIndex: number,
  ts: number,
): SimulatedTrialOutput {
  const layout = getMazeArenaLayout(level);
  const gridPath = findMazeGridPath(level);
  const rec = createPointPathRecorder(200, 24);
  const start = layout.startPos;
  rec.reset(start);

  const stepMs = 240;
  const extraEvents: Record<string, unknown>[] = [];
  const bumpIdx = gridPath.length > 3 && respRng.next() < 0.45 ? 1 + respRng.int(0, gridPath.length - 2) : -1;

  for (let i = 1; i < gridPath.length; i++) {
    const cell = gridPath[i]!;
    const pos = { x: (cell.x + 0.5) * layout.tileSize, y: (cell.y + 0.5) * layout.tileSize };
    rec.sample(stepMs, pos);
    if (i === bumpIdx) {
      extraEvents.push({
        type: 'wallBump',
        level,
        x: Math.round(pos.x * 10) / 10,
        y: Math.round(pos.y * 10) / 10,
        ts: ts - Math.max(100, (gridPath.length - i) * stepMs),
      });
    }
  }

  const recorded = rec.finish(layout.goalPos);
  return {
    outcome: { result: 'correct' },
    extraEvents,
    rawEvent: {
      trialIndex,
      level,
      result: 'correct',
      ts,
      type: 'trial',
      gridSize: layout.gridSize,
      catPath: recorded.catPath,
      durationMs: recorded.durationMs,
    },
  };
}

function simulateAnticipationTrial(
  trialRng: Rng,
  respRng: Rng,
  visible: boolean,
  level: number,
  trialIndex: number,
  accuracy: number,
  prevCatX: number,
  ts: number,
): SimulatedTrialOutput {
  const startCatX = Math.round(prevCatX);
  const trajectory = pickDuckTrajectory(trialRng, startCatX);
  const travelMs = travelMsForLevel(level);
  const catchWindowMs = catchWindowMsForLevel(level);
  const caught = respRng.next() < accuracy;
  const totalMs = caught ? Math.round(travelMs + 150 + respRng.next() * 350) : travelMs + catchWindowMs;
  const missOffset = (respRng.next() < 0.5 ? -1 : 1) * (18 + respRng.next() * 14);
  const finalCatX = clampPos(
    { x: caught ? trajectory.target.x + (respRng.next() - 0.5) * 6 : trajectory.target.x + missOffset, y: 90 },
    { x: CAT_MIN_X, y: 90 },
    { x: CAT_MAX_X, y: 90 },
  ).x;

  const rec = createScalarPathRecorder(220, 20);
  rec.reset(startCatX);
  const steps = Math.max(5, Math.min(14, Math.round(totalMs / 220)));
  const dt = totalMs / steps;
  for (let i = 1; i <= steps; i++) {
    const t = Math.min(1, (i / steps) * (caught ? 1.15 : 0.95));
    const curX = startCatX + (finalCatX - startCatX) * t;
    rec.sample(dt, curX);
  }
  const recorded = rec.finish(finalCatX);
  const result: TrialResultKind = caught ? 'correct' : 'missed';

  return {
    outcome: { result },
    nextCatX: finalCatX,
    rawEvent: {
      trialIndex,
      level,
      result,
      ts,
      visible,
      initCatX: startCatX,
      targetX: Math.round(trajectory.target.x),
      catX: Math.round(finalCatX),
      elapsedMs: totalMs,
      catXPath: recorded.catXPath,
      durationMs: recorded.durationMs,
    },
  };
}

function simulateDiscriminationTrial(
  trialRng: Rng,
  respRng: Rng,
  hasDelay: boolean,
  level: number,
  trialIndex: number,
  accuracy: number,
  ts: number,
): SimulatedTrialOutput {
  const diff = getDiscriminationDifficulty(level);
  const trial = generateDiscriminationTrial(trialRng, diff.diffAttrCount, diff.candidateCount);
  const isCorrect = respRng.next() < accuracy;
  const selected = isCorrect
    ? trial.correctIndex
    : (trial.correctIndex + 1 + respRng.int(0, Math.max(1, trial.candidates.length - 1))) % trial.candidates.length;
  const rtMs = Math.round(900 + level * 90 + respRng.next() * 700);
  const result: TrialResultKind = isCorrect ? 'correct' : 'error';

  return {
    outcome: { result },
    rawEvent: {
      trialIndex,
      level,
      result,
      ts,
      hasDelay,
      candidates: trial.candidates.length,
      selected,
      correctIndex: trial.correctIndex,
      rtMs,
    },
  };
}

function simulateNumberTrial(
  trialRng: Rng,
  respRng: Rng,
  level: number,
  trialIndex: number,
  accuracy: number,
  ts: number,
): SimulatedTrialOutput {
  const trial = generateNumberTrial(trialRng, level);
  const isCorrect = respRng.next() < accuracy;
  const choice = isCorrect ? trial.correctSide : trial.correctSide === 'L' ? 'R' : 'L';
  const rtMs = Math.round(800 + level * 80 + respRng.next() * 650);
  const result: TrialResultKind = isCorrect ? 'correct' : 'error';

  return {
    outcome: { result },
    rawEvent: {
      trialIndex,
      level,
      result,
      ts,
      target: trial.target,
      left: trial.left.count,
      right: trial.right.count,
      choice,
      correctSide: trial.correctSide,
      rtMs,
    },
  };
}

function simulateNumberStroopTrial(
  trialRng: Rng,
  respRng: Rng,
  level: number,
  trialIndex: number,
  accuracy: number,
  ts: number,
): SimulatedTrialOutput {
  const trial = generateStroopTrial(trialRng, level);
  const effAcc = trial.type === 'incongruent' ? Math.max(0.55, accuracy - 0.06) : accuracy;
  const isCorrect = respRng.next() < effAcc;
  const choice = isCorrect ? trial.correctSide : trial.correctSide === 'L' ? 'R' : 'L';
  const rtMs = Math.round(750 + (trial.type === 'incongruent' ? 180 : 0) + respRng.next() * 500);
  const result: TrialResultKind = isCorrect ? 'correct' : 'error';

  return {
    outcome: { result, countsTowardStreak: trial.type !== 'congruent' },
    rawEvent: {
      trialIndex,
      level,
      result,
      ts,
      congruency: trial.type,
      leftCount: trial.left.count,
      rightCount: trial.right.count,
      leftSym: trial.left.symbol,
      rightSym: trial.right.symbol,
      choice,
      correctSide: trial.correctSide,
      rtMs,
    },
  };
}

function simulateFarmerTrial(
  trialRng: Rng,
  respRng: Rng,
  level: number,
  trialIndex: number,
  accuracy: number,
  ts: number,
): SimulatedTrialOutput {
  const trial = generateFarmerTrial(trialRng, level);
  const isCorrect = respRng.next() < accuracy;
  const responded = trial.isNoGoTrial ? !isCorrect : isCorrect;
  const result: TrialResultKind = isCorrect ? 'correct' : trial.isNoGoTrial ? 'error' : 'missed';
  const satisfiesQualifier = trial.isNoGoTrial && isCorrect;
  const rtMs = responded ? Math.round(360 + respRng.next() * 420) : null;

  return {
    outcome: { result, satisfiesQualifier },
    rawEvent: {
      trialIndex,
      level,
      result,
      ts,
      kind: trial.kind,
      displayed: trial.kind === 'sheep' ? 'sheep' : 'wolf',
      responded,
      rtMs,
    },
  };
}

export function simulateExerciseTrial(params: {
  exerciseId: ExerciseId;
  exerciseSeed: string;
  respRng: Rng;
  level: number;
  trialIndex: number;
  accuracy: number;
  prevCatX: number;
  ts: number;
}): SimulatedTrialOutput {
  const { exerciseId, exerciseSeed, respRng, level, trialIndex, accuracy, prevCatX, ts } = params;
  const trialRng = createTrialRng(exerciseSeed, trialIndex);

  switch (exerciseId) {
    case 'side':
      return simulateSideTrial(level, trialIndex, respRng, accuracy, ts);
    case 'chase':
      return simulateChaseTrial(trialRng, respRng, level, trialIndex, accuracy, ts);
    case 'maze':
      return simulateMazeTrial(respRng, level, trialIndex, ts);
    case 'anticipation-visible':
      return simulateAnticipationTrial(trialRng, respRng, true, level, trialIndex, accuracy, prevCatX, ts);
    case 'anticipation-invisible':
      return simulateAnticipationTrial(trialRng, respRng, false, level, trialIndex, accuracy, prevCatX, ts);
    case 'discrimination':
      return simulateDiscriminationTrial(trialRng, respRng, false, level, trialIndex, accuracy, ts);
    case 'discrimination-delay':
      return simulateDiscriminationTrial(trialRng, respRng, true, level, trialIndex, accuracy, ts);
    case 'number':
      return simulateNumberTrial(trialRng, respRng, level, trialIndex, accuracy, ts);
    case 'number-stroop':
      return simulateNumberStroopTrial(trialRng, respRng, level, trialIndex, accuracy, ts);
    case 'farmer':
      return simulateFarmerTrial(trialRng, respRng, level, trialIndex, accuracy, ts);
  }
}
