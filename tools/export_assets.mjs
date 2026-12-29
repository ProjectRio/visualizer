#!/usr/bin/env node
// Writes everything the web modules load at runtime as static files, for a site
// that has no visualizer server:
//
//   node tools/export_assets.mjs <folder>
//
//   stadiums/<name>.json   what /api/stadium/<name> returns: the collision
//                          mesh with its Paint, Colours, Plan and Park sheets
//   parks/                 the park pictures and field plans (setAssetBase)
//   renders/               the stadium stills and their manifest
//
// Needs only Node, so a site can run it as part of its build.
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = path.join(root, 'rio_visualizer', 'data');
// Matches _EXTRAS in rio_visualizer/api.py.
const EXTRAS = [['Paint', 'paint'], ['Colours', 'colours'], ['Plan', 'plan'], ['Park', 'park']];

if (!process.argv[2]) {
  console.error('usage: node tools/export_assets.mjs <folder>');
  process.exit(1);
}
const out = path.resolve(process.argv[2]);

// Only the folders written here, so a wrong <folder> can't lose anything else.
for (const name of ['stadiums', 'parks', 'renders']) await rm(path.join(out, name), { recursive: true, force: true });
await mkdir(path.join(out, 'stadiums'), { recursive: true });

const names = (await readdir(path.join(data, 'stadiums'))).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
for (const name of names) {
  const stadium = JSON.parse(await readFile(path.join(data, 'stadiums', `${name}.json`), 'utf8'));
  for (const [key, suffix] of EXTRAS) {
    try {
      stadium[key] = JSON.parse(await readFile(path.join(data, 'extras', `${name}.${suffix}.json`), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  await writeFile(path.join(out, 'stadiums', `${name}.json`), JSON.stringify(stadium));
}
await cp(path.join(root, 'web', 'parks'), path.join(out, 'parks'), { recursive: true });
await cp(path.join(root, 'web', 'renders'), path.join(out, 'renders'), { recursive: true });
console.log(`visualizer assets: ${names.length} stadiums in ${out}`);
