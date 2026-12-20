// Emberwing Ridge Rescue — hand-in program (Node 22, standard library only).
// The game is plain static files under game/ (open game/index.html in a desktop
// browser; it plays offline with no network request). This program copies game/
// and screenshots/ into /output and writes /output/dossier.json with the vendored
// make.fun dossier library, exactly the bytes the grader rebuilds and compares.
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:  node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the gate: at most 4 screenshots of 256 KiB, game/ at most 993
// entries and 48 MiB, paths at most 1000 bytes, dossier text capped at 160 KiB.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) {
  cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const shots = existsSync(join(root, 'screenshots'))
    ? readdirSync(join(root, 'screenshots')).filter((name) => !name.startsWith('.')).length
    : 0;
  console.log(`Emberwing Ridge Rescue handed in: game/ + ${shots} screenshots, dossier.json ${dossier.length} bytes -> ${outDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
