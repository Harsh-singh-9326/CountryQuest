import fs from 'node:fs';
import path from 'node:path';
import { buildStandaloneGlobiSvg } from '../src/components/emotes/globi-svg-builder.js';
import { getUnlockedLaunchEmotes } from '../src/shared/emotes.js';

function main() {
  const outDir = path.resolve(process.cwd(), 'public', 'emotes');
  fs.mkdirSync(outDir, { recursive: true });

  const emotes = getUnlockedLaunchEmotes();
  for (const emote of emotes) {
    const svg = buildStandaloneGlobiSvg(emote.id);
    fs.writeFileSync(path.join(outDir, `${emote.id}.svg`), svg, 'utf8');
  }
  console.log(`Generated ${emotes.length} static fallback Globi SVGs in public/emotes/`);
}

main();
