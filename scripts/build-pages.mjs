import { copyFile, lstat, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, extname, join, relative, resolve } from 'node:path';

const output = resolve('dist/rick-os');
const rootFiles = [
  'index.html', 'keuken.html', 'notes.html', 'sw.js', 'manifest.json',
  'icon-192.png', 'icon-512.png'
];
const publicTypes = new Set([
  '.html', '.css', '.js', '.mjs', '.json', '.webmanifest',
  '.png', '.jpg', '.jpeg', '.svg', '.webp', '.avif', '.ico',
  '.woff', '.woff2', '.txt', '.mp3', '.mp4', '.ogg'
]);
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
const apps = tracked
  .filter(path => /^[a-z][a-z0-9-]*\/manifest\.webmanifest$/.test(path))
  .map(path => dirname(path));
const appFiles = tracked.filter(path => {
  const [app, ...parts] = path.split('/');
  return apps.includes(app) && parts.length > 0 &&
    parts.every(part => /^[a-z0-9][a-z0-9._-]*$/i.test(part)) &&
    !parts.some(part => /^(fixtures?|tests?|private|secrets?|backups?)$/i.test(part)) &&
    !/(?:^|[._-])(?:private|secrets?|credentials?|env)(?:[._-]|$)/i.test(parts.at(-1)) &&
    !/(?:^|[._-])backups?[._-].*\.(?:json|txt)$/i.test(parts.at(-1)) &&
    !/(?:^|[._-])backups?\.(?:json|txt)$/i.test(parts.at(-1)) &&
    publicTypes.has(extname(path).toLowerCase());
});

await rm(output, { recursive: true, force: true });
for (const path of [...rootFiles, ...appFiles]) {
  const target = join(output, path);
  if (!(await lstat(path)).isFile()) throw new Error(`Ongeldig Pages-bestand: ${path}`);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(path, target);
}

for (const app of apps) {
  const files = await readdir(join(output, app));
  for (const required of ['index.html', 'manifest.webmanifest', 'sw.js']) {
    if (!files.includes(required)) throw new Error(`${app}: ${required} ontbreekt`);
  }
}

const revision = process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
await writeFile(join(output, 'versie.json'), JSON.stringify({ commit: revision }) + '\n');
await writeFile(join(output, '.nojekyll'), '');
console.log(`${relative('.', output)}: ${apps.length} app(s), commit ${revision}`);
