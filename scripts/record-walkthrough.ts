#!/usr/bin/env node
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright-core';
import { KeySteerer, findArenaPath, pickWaypoint, type Rect, type Vec2 } from './walkthrough-nav';

/**
 * Automatisierter Live-Walkthrough-Recorder für einen echten Trainingstag
 * (Issue #98): startet die App gegen lokale Firebase-Emulatoren, spielt
 * Tag 1 per echter Tastatursteuerung inkl. Einführungskarten, Levelwechseln,
 * absichtlichem Fehler-Feedback, Block-Übergängen und Abschlussbildschirm
 * durch und erzeugt ein kompaktes Video samt Kapitel-/Zeitstempel-Protokoll.
 */

const PORT = 4173;
const APP_URL = `http://127.0.0.1:${PORT}`;
const EMULATOR_EMAIL = 'test-supervisor@mindcat.local';
const EMULATOR_PASSWORD = 'Test123456!';
const DEFAULT_BUDGET_MS = 90_000;

interface Chapter {
  timeSec: number;
  label: string;
}

interface ArenaSnapshot {
  kind: 'intro' | 'side' | 'chase' | 'maze' | 'reward' | 'celebration' | 'saveError' | 'dashboard' | 'other';
  introId?: string;
  level?: number;
  flashing?: boolean;
  cat?: Vec2;
  catSize?: number;
  umbrella?: Vec2;
  grass?: Rect[];
  mud?: Rect[];
  puddles?: Rect[];
  walls?: Rect[];
  mazeGoal?: Vec2;
  mazeTileSize?: number;
}

function formatTs(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function resolveBrowserExecutable(): string | undefined {
  if (process.env.PLAYWRIGHT_CHROME_PATH && fs.existsSync(process.env.PLAYWRIGHT_CHROME_PATH)) {
    return process.env.PLAYWRIGHT_CHROME_PATH;
  }
  const cacheDirs = [
    path.join(os.homedir(), 'Library/Caches/ms-playwright'),
    path.join(os.homedir(), '.cache/ms-playwright'),
  ];
  for (const cacheDir of cacheDirs) {
    if (!fs.existsSync(cacheDir)) continue;
    const entries = fs.readdirSync(cacheDir).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const entry of entries) {
      const candidates = [
        path.join(cacheDir, entry, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
        path.join(cacheDir, entry, 'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
        path.join(cacheDir, entry, 'chrome-linux/chrome'),
      ];
      const match = candidates.find((c) => fs.existsSync(c));
      if (match) return match;
    }
  }
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return fs.existsSync(macChrome) ? macChrome : undefined;
}

function seedEmulatorParticipant(): void {
  const res = spawnSync(
    'npx',
    ['tsx', 'scripts/seed-participant.ts', '--emulator', '--age', '6', '--name', 'Mia', '--days', '0', '--no-post'],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        VITE_FIREBASE_PROJECT_ID: 'demo-mindcat',
        VITE_FIREBASE_API_KEY: 'demo-key',
      },
    },
  );
  if (res.status !== 0) {
    throw new Error(`Emulator-Seeding fehlgeschlagen (Exit ${res.status ?? 'unknown'})`);
  }
}

async function startViteServer(budgetMs: number): Promise<ChildProcess> {
  const child = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      VITE_USE_FIREBASE_EMULATOR: 'true',
      VITE_FIREBASE_API_KEY: 'demo-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'demo-mindcat.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'demo-mindcat',
      VITE_FIREBASE_STORAGE_BUCKET: 'demo-mindcat.appspot.com',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '123456789',
      VITE_FIREBASE_APP_ID: '1:123456789:web:demo',
      VITE_SESSION_TARGET_DURATION_MS: String(budgetMs),
    },
  });

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(APP_URL);
      if (resp.ok) return child;
    } catch {
      // Server startet noch
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  child.kill('SIGTERM');
  throw new Error(`Vite-Server unter ${APP_URL} nach 30s nicht erreichbar.`);
}

async function readSnapshot(page: Page): Promise<ArenaSnapshot> {
  return page.evaluate((): ArenaSnapshot => {
    const introEl = document.querySelector('[data-testid^="exercise-intro-"]');
    if (introEl) {
      const id = introEl.getAttribute('data-testid')?.replace('exercise-intro-', '') ?? '';
      return { kind: 'intro', introId: id };
    }

    const h2Text = Array.from(document.querySelectorAll('h2')).map((h) => h.textContent ?? '').join(' ');
    if (h2Text.includes('Speichern fehlgeschlagen')) return { kind: 'saveError' };
    if (h2Text.includes('geschafft!') && h2Text.includes('Trainingstag')) return { kind: 'celebration' };
    if (h2Text.includes('Geschafft!')) return { kind: 'reward' };

    const levelMatch = document.body.textContent?.match(/Level\s+(\d+)/);
    const level = levelMatch ? Number(levelMatch[1]) : undefined;
    const catEl = document.querySelector<HTMLElement>('[data-testid="arena-cat"]');
    const cat = catEl
      ? { x: parseFloat(catEl.style.left || '0'), y: parseFloat(catEl.style.top || '0') }
      : undefined;
    const catSize = catEl ? parseFloat(catEl.style.width || '10') : 10;
    const catText = catEl?.textContent ?? '';
    const flashing = catText.includes('😸') || catText.includes('🙀');

    if (document.querySelector('[data-testid="side-grass"]')) {
      const mapRects = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="side-grass"]')).map((el) => ({
        x: parseFloat(el.style.left || '0'),
        y: parseFloat(el.style.top || '0'),
        width: parseFloat(el.style.width || '0'),
        height: parseFloat(el.style.height || '0'),
      }));
      const mudRects = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="side-mud"]')).map((el) => ({
        x: parseFloat(el.style.left || '0'),
        y: parseFloat(el.style.top || '0'),
        width: parseFloat(el.style.width || '0'),
        height: parseFloat(el.style.height || '0'),
      }));
      const puddleRects = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="side-puddle"]')).map((el) => ({
        x: parseFloat(el.style.left || '0'),
        y: parseFloat(el.style.top || '0'),
        width: parseFloat(el.style.width || '0'),
        height: parseFloat(el.style.height || '0'),
      }));
      return { kind: 'side', level, flashing, cat, catSize, grass: mapRects, mud: mudRects, puddles: puddleRects };
    }
    const umbEl = document.querySelector<HTMLElement>('[data-testid="chase-umbrella"]');
    if (umbEl) {
      return {
        kind: 'chase',
        level,
        flashing,
        cat,
        catSize,
        umbrella: { x: parseFloat(umbEl.style.left || '0'), y: parseFloat(umbEl.style.top || '0') },
      };
    }
    if (document.querySelector('[data-testid="maze-layout"]')) {
      const goalEl = document.querySelector<HTMLElement>('[data-testid="maze-goal"]');
      const wallRects = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="maze-wall"]')).map((el) => ({
        x: parseFloat(el.style.left || '0'),
        y: parseFloat(el.style.top || '0'),
        width: parseFloat(el.style.width || '0'),
        height: parseFloat(el.style.height || '0'),
      }));
      return {
        kind: 'maze',
        level,
        flashing,
        cat,
        catSize,
        walls: wallRects,
        mazeGoal: goalEl
          ? { x: parseFloat(goalEl.style.left || '0'), y: parseFloat(goalEl.style.top || '0') }
          : undefined,
        mazeTileSize: goalEl ? parseFloat(goalEl.style.width || '10') : 10,
      };
    }
    if (document.body.textContent?.includes('Das Rueda (2005) Protokoll')) {
      return { kind: 'dashboard' };
    }
    return { kind: 'other' };
  });
}

async function runWalkthrough(page: Page, startMs: number): Promise<Chapter[]> {
  const chapters: Chapter[] = [];
  const mark = (label: string) => {
    const timeSec = (Date.now() - startMs) / 1000;
    chapters.push({ timeSec, label });
    console.log(`[${formatTs(timeSec)}] ${label}`);
  };

  await page.goto(APP_URL, { waitUntil: 'networkidle' });
  mark('Login-Ansicht');

  await page.locator('input[type="email"]').fill(EMULATOR_EMAIL);
  await page.locator('input[type="password"]').fill(EMULATOR_PASSWORD);
  await page.locator('button[type="submit"]').click();

  await page.getByText('Mia').first().waitFor({ timeout: 15_000 });
  mark('Kinderauswahl (Mia)');
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');

  const startBtn = page.getByRole('button', { name: /Trainingstag 1 von 5 starten/i });
  await startBtn.waitFor({ timeout: 15_000 });
  mark('Dashboard — Trainingsplan (Tag 1 Vorschau)');
  await page.waitForTimeout(1500);
  await startBtn.click();

  const steerer = new KeySteerer(page);
  let lastKind = '';
  let lastExercise = '';
  let lastLevel = 0;
  let didIntentionalError = false;
  let cachedPath: Vec2[] = [];
  let cachedPathKey = '';
  let lastCatPos: Vec2 | null = null;
  let stuckTicks = 0;

  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    const snap = await readSnapshot(page);

    if (snap.flashing) {
      await steerer.releaseAll();
      cachedPathKey = '';
      stuckTicks = 0;
      await page.waitForTimeout(80);
      continue;
    }

    if (snap.cat && lastCatPos && Math.hypot(snap.cat.x - lastCatPos.x, snap.cat.y - lastCatPos.y) < 0.2) {
      stuckTicks += 1;
      if (stuckTicks >= 6) {
        await steerer.releaseAll();
        cachedPathKey = '';
        stuckTicks = 0;
      }
    } else {
      stuckTicks = 0;
    }
    lastCatPos = snap.cat ?? null;

    if (snap.kind === 'intro') {
      await steerer.releaseAll();
      if (lastKind !== `intro:${snap.introId}`) {
        lastKind = `intro:${snap.introId}`;
        mark(`Einführungskarte: ${snap.introId}`);
        await page.waitForTimeout(1600);
        await page.keyboard.press('Enter');
      }
      await page.waitForTimeout(120);
      continue;
    }

    if (snap.kind === 'reward') {
      await steerer.releaseAll();
      if (lastKind !== 'reward') {
        lastKind = 'reward';
        mark(`Belohnungsbildschirm nach ${lastExercise}`);
        await page.waitForTimeout(2300);
        await page.keyboard.press('Enter');
      }
      await page.waitForTimeout(150);
      continue;
    }

    if (snap.kind === 'saveError') {
      await steerer.releaseAll();
      mark('Speicherfehler-Ansicht (Speichern fehlgeschlagen)');
      await page.waitForTimeout(2500);
      break;
    }

    if (snap.kind === 'celebration') {
      await steerer.releaseAll();
      mark('Tagesabschluss (Trainingstag 1 geschafft!)');
      await page.waitForTimeout(3000);
      await page.getByRole('button', { name: /Zurück zum Dashboard/i }).click();
      await page.getByText(/Das Rueda \(2005\) Protokoll/i).waitFor({ timeout: 15_000 });
      mark('Rückkehr ins Dashboard (Tag 1 abgeschlossen)');
      await page.waitForTimeout(2000);
      break;
    }

    if (snap.kind === 'side' && snap.cat && snap.grass) {
      if (lastExercise !== 'side') {
        lastExercise = 'side';
        lastLevel = snap.level ?? 1;
        mark(`Übung startet: Side (Level ${lastLevel})`);
      } else if (snap.level && snap.level > lastLevel) {
        lastLevel = snap.level;
        mark(`Side: Level-Up → Level ${lastLevel}`);
      }
      lastKind = 'side';

      // Auf Level 2 einmal absichtlich in den unteren Schlamm steuern, um Fehler-Feedback zu zeigen.
      if (!didIntentionalError && snap.level === 2 && (snap.mud?.length ?? 0) > 0) {
        mark('Side: Absichtlicher Fehler (Schlamm-Feedback)');
        didIntentionalError = true;
        await steerer.steerToward(snap.cat, { x: 50, y: 95 });
        await page.waitForTimeout(1200);
        await steerer.releaseAll();
        continue;
      }

      const key = `side:${snap.level}:${snap.grass.length}:${snap.puddles?.length ?? 0}`;
      if (cachedPathKey !== key || cachedPath.length === 0) {
        cachedPathKey = key;
        cachedPath = findArenaPath({
          start: snap.cat,
          obstacles: [...(snap.mud ?? []), ...(snap.puddles ?? [])],
          margin: 6.5,
          isGoal: (p) =>
            snap.grass!.some((g) => p.x >= g.x - 1 && p.x <= g.x + g.width + 1 && p.y >= g.y - 1 && p.y <= g.y + g.height + 1),
          diagonal: false,
        });
      }
      const wp = pickWaypoint(snap.cat, cachedPath, 3) ?? { x: snap.grass[0]!.x + snap.grass[0]!.width / 2, y: snap.grass[0]!.y + snap.grass[0]!.height / 2 };
      await steerer.steerToward(snap.cat, wp, 1.2);
      await page.waitForTimeout(45);
      continue;
    }

    if (snap.kind === 'chase' && snap.cat && snap.umbrella) {
      if (lastExercise !== 'chase') {
        lastExercise = 'chase';
        lastLevel = snap.level ?? 1;
        mark(`Übung startet: Chase (Level ${lastLevel})`);
      } else if (snap.level && snap.level > lastLevel) {
        lastLevel = snap.level;
        mark(`Chase: Level-Up → Level ${lastLevel}`);
      }
      lastKind = 'chase';
      await steerer.steerToward(snap.cat, snap.umbrella, 1.5);
      await page.waitForTimeout(40);
      continue;
    }

    if (snap.kind === 'maze' && snap.cat && snap.walls && snap.mazeGoal) {
      if (lastExercise !== 'maze') {
        lastExercise = 'maze';
        lastLevel = snap.level ?? 1;
        mark(`Übung startet: Maze (Level ${lastLevel})`);
      } else if (snap.level && snap.level > lastLevel) {
        lastLevel = snap.level;
        mark(`Maze: Level-Up → Level ${lastLevel}`);
      }
      lastKind = 'maze';

      const key = `maze:${snap.level}:${snap.walls.length}`;
      if (cachedPathKey !== key || cachedPath.length === 0) {
        cachedPathKey = key;
        const margin = Math.max(2.5, (snap.catSize ?? 10) * 0.44);
        const goalR = Math.max(3, (snap.mazeTileSize ?? 10) * 0.45);
        cachedPath = findArenaPath({
          start: snap.cat,
          obstacles: snap.walls,
          margin,
          isGoal: (p) => Math.hypot(p.x - snap.mazeGoal!.x, p.y - snap.mazeGoal!.y) <= goalR,
          diagonal: false,
        });
      }
      const wp = pickWaypoint(snap.cat, cachedPath, 2) ?? snap.mazeGoal;
      await steerer.steerToward(snap.cat, wp, 1.0);
      await page.waitForTimeout(40);
      continue;
    }

    await steerer.releaseAll();
    await page.waitForTimeout(100);
  }

  await steerer.releaseAll();
  return chapters;
}

function resolvePlaywrightFfmpeg(): string | undefined {
  const cacheDirs = [
    path.join(os.homedir(), 'Library/Caches/ms-playwright'),
    path.join(os.homedir(), '.cache/ms-playwright'),
  ];
  for (const cacheDir of cacheDirs) {
    if (!fs.existsSync(cacheDir)) continue;
    const entries = fs.readdirSync(cacheDir).filter((d) => d.startsWith('ffmpeg-')).sort().reverse();
    for (const entry of entries) {
      const candidates = [
        path.join(cacheDir, entry, 'ffmpeg-mac'),
        path.join(cacheDir, entry, 'ffmpeg-linux'),
      ];
      const match = candidates.find((c) => fs.existsSync(c));
      if (match) return match;
    }
  }
  return undefined;
}

function finalizeVideo(webmPath: string, outDir: string): string {
  fs.mkdirSync(outDir, { recursive: true });
  const mp4Path = path.join(outDir, 'walkthrough-day1.mp4');
  const ffmpegBin = fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
  const mp4Run = spawnSync(
    ffmpegBin,
    [
      '-y',
      '-i',
      webmPath,
      '-c:v',
      'libx264',
      '-crf',
      '28',
      '-preset',
      'fast',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      mp4Path,
    ],
    { encoding: 'utf8' },
  );
  if (mp4Run.status === 0 && fs.existsSync(mp4Path)) {
    return mp4Path;
  }

  const outWebm = path.join(outDir, 'walkthrough-day1.webm');
  const pwFfmpeg = resolvePlaywrightFfmpeg();
  if (pwFfmpeg) {
    const vp9Run = spawnSync(
      pwFfmpeg,
      ['-y', '-i', webmPath, '-c:v', 'libvpx-vp9', '-crf', '38', '-b:v', '0', '-deadline', 'good', '-cpu-used', '4', '-r', '15', '-an', outWebm],
      { encoding: 'utf8' },
    );
    if (vp9Run.status === 0 && fs.existsSync(outWebm)) {
      return outWebm;
    }
  }
  fs.copyFileSync(webmPath, outWebm);
  return outWebm;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      'budget-ms': { type: 'string', default: String(DEFAULT_BUDGET_MS) },
      'out-dir': { type: 'string', default: 'docs/walkthrough' },
    },
  });
  const budgetMs = Number(values['budget-ms']) || DEFAULT_BUDGET_MS;
  const outDir = path.resolve(process.cwd(), values['out-dir']);
  const tmpVideoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindcat-video-'));

  console.log('🌱 Seede Emulator-Probandin "Mia" (6J, Baseline abgeschlossen)...');
  seedEmulatorParticipant();

  console.log(`🚀 Starte Vite-Dev-Server (Zeitbudget: ${budgetMs} ms)...`);
  const viteProc = await startViteServer(budgetMs);

  const runtimeErrors: string[] = [];
  let chapters: Chapter[];
  let rawVideoPath = '';

  try {
    const executablePath = resolveBrowserExecutable();
    console.log(`🎬 Starte Chromium (${executablePath ?? 'channel: chrome'})...`);
    const browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: tmpVideoDir, size: { width: 1280, height: 720 } },
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => runtimeErrors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') runtimeErrors.push(`console.error: ${msg.text()}`);
    });

    const startMs = Date.now();
    chapters = await runWalkthrough(page, startMs);

    const video = page.video();
    await context.close();
    await browser.close();
    if (video) rawVideoPath = await video.path();
  } finally {
    viteProc.kill('SIGTERM');
  }

  if (!rawVideoPath || !fs.existsSync(rawVideoPath)) {
    throw new Error('Keine Video-Aufzeichnung erzeugt.');
  }

  const finalVideo = finalizeVideo(rawVideoPath, outDir);
  const sizeMb = (fs.statSync(finalVideo).size / (1024 * 1024)).toFixed(2);
  const reportPath = path.join(outDir, 'walkthrough-day1.md');
  const report = [
    '# Mindcat Trainingsdurchlauf — Tag 1 (6-Jahre-Kohorte)',
    '',
    `- **Video:** \`${path.relative(process.cwd(), finalVideo)}\` (${sizeMb} MB)`,
    `- **Zeitbudget:** ${budgetMs} ms`,
    `- **Runtime-Fehler im Browser:** ${runtimeErrors.length}`,
    '',
    '## Kapitel- & Zeitstempel-Übersicht',
    '',
    ...chapters.map((c) => `- \`${formatTs(c.timeSec)}\` — ${c.label}`),
    '',
    ...(runtimeErrors.length > 0
      ? ['## Beobachtete Browser-Fehler', '', ...runtimeErrors.map((e) => `- ${e}`), '']
      : []),
  ].join('\n');

  fs.writeFileSync(reportPath, report, 'utf8');
  fs.rmSync(tmpVideoDir, { recursive: true, force: true });

  console.log(`\n✅ Video gespeichert: ${finalVideo} (${sizeMb} MB)`);
  console.log(`📝 Kapitel-Protokoll: ${reportPath}`);
  if (runtimeErrors.length > 0) {
    console.warn(`⚠️ ${runtimeErrors.length} Browser-Fehler protokolliert.`);
  }
}

void main().catch((err) => {
  console.error('❌ Walkthrough-Aufzeichnung fehlgeschlagen:', err);
  process.exit(1);
});
