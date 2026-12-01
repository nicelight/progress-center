import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, extname } from 'node:path';

const root = new URL('../', import.meta.url);
let manifest;
try {
  manifest = JSON.parse(await readFile(new URL('.openai/hosting.json', root), 'utf8'));
  if (!manifest.project_id) throw new Error('Missing Site project identity');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const contentTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const assets = {};
async function addTree(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const pathname = join(directory, entry.name), webpath = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) await addTree(pathname, webpath);
    else {
      const ext = extname(entry.name), buffer = await readFile(pathname);
      const text = ['.html', '.css', '.js', '.svg', '.txt'].includes(ext);
      assets[webpath] = { data: buffer.toString(text ? 'utf8' : 'base64'), encoding: text ? 'utf8' : 'base64', type: contentTypes[ext] || 'application/octet-stream' };
    }
  }
}
await addTree(new URL('web/', root).pathname);
const shared = await readFile(new URL('shared/questionnaire.js', root), 'utf8');
assets['/questionnaire.js'] = { data: shared, encoding: 'utf8', type: 'text/javascript; charset=utf-8' };

// Include referenced assets in the version, so an unchanged importer picks up
// a new URL when a nested dependency changes. Unrelated files keep their URLs.
const digest = data => createHash('sha256').update(data).digest('hex').slice(0, 32);
const paths = Object.keys(assets);
const dependencies = new Map();
const sourceHashes = new Map();
function rewriteReferences(path, replace) {
  const data = assets[path].data;
  if (!/\.(html|css|js)$/.test(path)) return data;
  // Local literals in HTML attributes, CSS url() and ES module imports.
  return data.replace(/(?<=["'(])((?:\/(?!\/)|\.\.?\/)[\w./-]+)(?=["')])/g, ref => {
    const target = new URL(ref, 'https://build.invalid' + path).pathname;
    return Object.hasOwn(assets, target) ? replace(ref, target) : ref;
  });
}
for (const path of paths) {
  sourceHashes.set(path, digest(assets[path].data));
  const refs = new Set();
  rewriteReferences(path, (ref, target) => { refs.add(target); return ref; });
  dependencies.set(path, refs);
}
for (const path of paths) {
  const reachable = new Set([path]);
  for (const current of reachable) {
    for (const target of dependencies.get(current)) reachable.add(target);
  }
  assets[path].version = digest(JSON.stringify([...reachable].sort().map(key => [key, sourceHashes.get(key)])));
}
for (const path of paths) {
  const asset = assets[path];
  asset.data = rewriteReferences(path, (ref, target) => ref + '?v=' + assets[target].version);
  asset.etag = 'W/"' + digest(asset.data) + '"';
}
const httpCache = await readFile(new URL('shared/http-cache.js', root), 'utf8');
let api = await readFile(new URL('worker/api.js', root), 'utf8');
let worker = await readFile(new URL('worker/index.js', root), 'utf8');
api = api.replace(/^import[^\n]+\n/gm, '').replace(/^export /gm, '');
worker = worker.replace(/^import[^\n]+\n/gm, '');
const bundled = `// Built from tracked source. No runtime dependencies.\n${shared.replace(/^export /gm, '')}\n${httpCache.replace(/^export /gm, '')}\n${api}\nconst ASSETS = ${JSON.stringify(assets)};\n${worker}`;
await rm(new URL('dist/', root), { recursive: true, force: true });
await mkdir(new URL('dist/server/', root), { recursive: true });
await writeFile(new URL('dist/server/index.js', root), bundled);
if (manifest) {
  await mkdir(new URL('dist/.openai/', root), { recursive: true });
  await writeFile(new URL('dist/.openai/hosting.json', root), JSON.stringify(manifest, null, 2) + '\n');
}
console.log(`Built Worker: ${Object.keys(assets).length} embedded assets, ${Buffer.byteLength(bundled)} bytes.`);
