// Lantern Skies: The Dusk Mail Run — entry program (Node 22, standard library
// only). The game is this directory's game/ folder: plain static files a
// desktop browser plays offline (game/index.html plus its ES modules, keyboard
// and mouse, no network request). This program hands it in: it copies game/
// and screenshots/ to /output and writes /output/dossier.json with the vendored
// make.fun library. The copy is byte-for-byte, so two runs write identical
// output.
//
// Play it locally:  node serve.ts   then open http://localhost:8080
// Outside the grader:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('Lantern Skies: game/, screenshots/ and dossier.json written to', out);
