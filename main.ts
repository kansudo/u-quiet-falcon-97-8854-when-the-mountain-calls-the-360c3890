// When the Mountain Calls — the hand-in program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop browser loads
// offline (game/index.html and its ES modules, no library, no network request). The program
// copies game/ and screenshots/ beside this file to /output and writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library. Outside the grader's
// container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an entry
// the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files
// in game/ or 48 MiB of game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

/** One line per problem buildDossier would refuse, so a local run names the cause. */
function listProblems(): string[] {
  const problems: string[] = [];
  const gameDir = join(out, 'game');
  let entries = 0;
  let bytes = 0;
  const walk = (dir: string, rel: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(path) > caps.game_path_max_bytes) problems.push(`game/${path}: path over ${caps.game_path_max_bytes} bytes`);
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full, path);
      else if (entry.isFile()) bytes += lstatSync(full).size;
      else problems.push(`game/${path}: not a plain file or directory`);
    }
  };
  try {
    walk(gameDir, '');
  } catch {
    problems.push('game/ cannot be read');
  }
  if (entries > caps.game_max_files) problems.push(`game/ has ${entries} entries (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes) problems.push(`game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  const shotsDir = join(out, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).sort()
    : [];
  if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ has ${shots.length} images (need 3 or 4)`);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`screenshots/${name}: bad name`);
    if (lstatSync(join(shotsDir, name)).size > caps.screenshots.max_bytes) problems.push(`screenshots/${name}: over 256 KiB`);
  }
  return problems;
}

try {
  const bytes = buildDossier(out, caps);
  if (bytes.length === 0) throw new Error('buildDossier wrote an empty dossier');
  writeFileSync(join(out, 'dossier.json'), bytes);
  console.log(`dossier.json written to ${out} (${bytes.length.toLocaleString('en-US')} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = listProblems();
  console.error('main.ts: no dossier.json written: buildDossier refuses this entry:');
  for (const problem of problems.length > 0 ? problems : [err.message]) console.error(`  ${problem}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}
