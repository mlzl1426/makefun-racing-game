// APEX LANTERN GP hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ next to this file into the output dir
// (MAKEFUN_OUTPUT_DIR locally, /output in the grader) and writes
// dossier.json with the kit's vendored buildDossier. Deterministic:
// two runs write identical bytes.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Copy an explicit file list (not whole directories) so the output is
// exactly this entry's files, whatever else the repository may hold.
const GAME_FILES = [
  'game/index.html',
  'game/src/tracks.js',
  'game/src/cars.js',
  'game/src/race.js',
  'game/src/render.js',
  'game/src/hud.js',
  'game/src/main.js',
];
const SHOT_FILES = [
  'screenshots/1-cover.jpg',
  'screenshots/2-grid.jpg',
  'screenshots/3-night.jpg',
  'screenshots/4-results.jpg',
];

mkdirSync(out, { recursive: true });
for (const rel of [...GAME_FILES, ...SHOT_FILES]) {
  const dest = join(out, rel);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(here, rel), dest);
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier written');
} catch (err) {
  if (err instanceof DossierError) {
    console.error('dossier refused:', err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
