// Copies the extension's decision code and timetable into the web app as ES modules, so both
// products rank trains, pick seats and work out opening times in exactly the same way.
//
//   npm run sync-engine            rewrite src/engine/vendor
//   npm run sync-engine -- --check fail if the copies are out of date
//
// The web app builds without this script. It is only needed after changing the extension.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(web, '..', 'bdrailway_bot', 'chrome_extension', 'src');
const out = join(web, 'src', 'engine', 'vendor');
const check = process.argv.includes('--check');

if (!existsSync(source)) {
  console.log('The extension source is not here (standalone copy), so there is nothing to sync.');
  process.exit(0);
}

const banner = (file) => `// Copied from bdrailway_bot/chrome_extension/src/${file} by scripts/sync-engine.mjs. Do not edit.\n`;

function asModule(file, name) {
  const code = readFileSync(join(source, file), 'utf8').replace(/\r\n/g, '\n');
  const body = code
    .replace(/^ {2}if \(typeof module !== 'undefined'\).*\n/m, '')
    .replace(/\}\)\(globalThis\);\s*$/, '})(root);\n');
  if (!body.endsWith('})(root);\n')) throw new Error(`${file} no longer has the shape this script expects`);
  return `${banner(file)}const root = {};\n${body}export const ${name} = root.${name};\n`;
}

const data = readFileSync(join(source, 'railway-data.js'), 'utf8').replace(/\r\n/g, '\n');
const files = {
  'core.js': asModule('core.js', 'SeatCore'),
  'railway.js': asModule('railway.js', 'Railway'),
  'railway-data.js': banner('railway-data.js') + data.replace('globalThis.RAILWAY_DATA =', 'export const RAILWAY_DATA ='),
};

let stale = 0;
for (const [name, content] of Object.entries(files)) {
  const path = join(out, name);
  if (check) {
    if (!existsSync(path) || readFileSync(path, 'utf8').replace(/\r\n/g, '\n') !== content) {
      console.error(`${name} is out of date. Run: npm run sync-engine`);
      stale += 1;
    }
  } else {
    writeFileSync(path, content);
    console.log(`wrote src/engine/vendor/${name}`);
  }
}
process.exit(stale ? 1 : 0);
