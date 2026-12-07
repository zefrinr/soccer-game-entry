// Pocket Cup Soccer — the entry program (Node 22, standard library only).
// It copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json with the vendored make.fun library, so the gate and the
// judge see exactly what is in this repository.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest refuse an
// entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more
// than 993 files in game/ or 48 MiB of game files in all; a path under game/ over
// 1000 bytes). game/ counts beside /output's own 1000-entry cap, its screenshots/
// and dossier.json, so leave them room.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${explainRefusal(out, err)}`);
  process.exitCode = 1;
}

/** One plain-English line per problem buildDossier would refuse, for local runs. */
function explainRefusal(dir: string, err: Error): string {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  try {
    let entries = 0;
    let bytes = 0;
    const walk = (d: string): void => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        entries++;
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.isFile()) bytes += lstatSync(p).size;
        else problems.push(`game/${e.name} is not a plain file`);
      }
    };
    walk(gameDir);
    if (entries > 993) problems.push(`game/ has ${entries} entries (max 993)`);
    if (bytes > 50331648) problems.push(`game/ is ${bytes} bytes (max 50331648)`);
  } catch {
    problems.push('game/ cannot be read');
  }
  const shotsDir = join(dir, 'screenshots');
  try {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > 4) problems.push(`screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) problems.push(`screenshots/${name} is ${size} bytes (max 262144)`);
    }
  } catch {
    problems.push('screenshots/ cannot be read');
  }
  if (problems.length === 0) return err.message;
  return `${problems.join('; ')} (buildDossier stopped at: ${err.message})`;
}
