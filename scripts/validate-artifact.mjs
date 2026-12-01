import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workerPath = resolve(projectRoot, "dist/server/index.js");
const source = await readFile(workerPath, 'utf8');

// A data URL forces ESM parsing even though the generated output has no package.json.
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const workerModule = await import(moduleUrl);
assert.equal(
  typeof workerModule.default?.fetch,
  "function",
  `${pathToFileURL(workerPath)} must export default.fetch`,
);

const request = (path, init) => workerModule.default.fetch(new Request(new URL(path, 'https://preview.invalid'), init));
const page = await request('/');
assert.equal(page.status, 200);
assert.match(page.headers.get('Cache-Control'), /no-cache/);
const tag = page.headers.get('ETag');
assert.ok(tag);
const unchanged = await request('/', { headers: { 'If-None-Match': tag } });
assert.equal(unchanged.status, 304);
assert.equal(await unchanged.text(), '');

const html = await page.text();
const stylesheet = html.match(/href="(\/assets\/fonts\.css\?v=[a-f0-9]+)"/)?.[1];
assert.ok(stylesheet, 'Missing versioned font stylesheet');
const css = await request(stylesheet);
assert.match(css.headers.get('Cache-Control'), /immutable/);
const fontPath = (await css.text()).match(/url\('([^']+\.woff2\?v=[a-f0-9]+)'\)/)?.[1];
assert.ok(fontPath, 'Missing versioned WOFF2');
const font = await request(fontPath, { method: 'HEAD' });
assert.equal(font.status, 200);
assert.equal(font.headers.get('Content-Type'), 'font/woff2');
assert.match(font.headers.get('Cache-Control'), /immutable/);
assert.equal(await font.text(), '');
assert.match((await request('/api/config')).headers.get('Cache-Control'), /no-store/);
console.log("Validated Worker, HTML revalidation, versioned font assets and API cache policy.");
