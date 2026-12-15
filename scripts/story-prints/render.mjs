// Render scripts/story-prints/index.html to a 1080x1920 MP4 for Instagram stories.
// Usage: node render.mjs <out.mp4> [print-image] [--stills t1,t2,...]
// Needs `playwright` resolvable (NODE_PATH) and ffmpeg on PATH.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = process.env.STORY_DIR || dirname(fileURLToPath(import.meta.url));
const [out, img, flag, list] = process.argv.slice(2);
const FPS = 30;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
let url = pathToFileURL(join(here, 'index.html')).href;
if (img && img !== '-') url += `?img=${encodeURIComponent(pathToFileURL(resolve(img)).href)}`;
await page.goto(url);
await page.evaluate(() => window.ready);
const duration = await page.evaluate(() => window.DURATION);

if (flag === '--stills') {
  for (const t of list.split(',').map(Number)) {
    await page.evaluate((t) => window.render(t), t);
    await page.screenshot({ path: `${out}-${t}.png` });
  }
} else {
  const dir = mkdtempSync(join(tmpdir(), 'story-'));
  const frames = Math.round(duration * FPS);
  for (let i = 0; i < frames; i++) {
    await page.evaluate((t) => window.render(t), i / FPS);
    await page.screenshot({ path: join(dir, `f${String(i).padStart(4, '0')}.png`) });
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(dir, 'f%04d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', out]);
  rmSync(dir, { recursive: true });
}
await browser.close();
