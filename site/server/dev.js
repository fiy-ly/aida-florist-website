// Runs the site on this computer: http://localhost:4180
// With --phone, phones on the same Wi-Fi can open the shop on the ports given (--phone=4181,4174). The admin never answers there.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openStore } from './store.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), PUBLIC = join(ROOT, 'public');
const DATA = process.env.DATA_DIR || join(ROOT, '.data'), PORT = Number(process.env.PORT) || 4180;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain', '.mp4': 'video/mp4' };

mkdirSync(DATA, { recursive: true });
const keys = join(DATA, 'keys.json'), random = (n) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString('base64url');
if (!existsSync(keys)) writeFileSync(keys, JSON.stringify({ adminPath: random(18), secret: random(32) }));
const settings = JSON.parse(readFileSync(keys, 'utf8'));
const handle = createApp({ ...settings, store: openStore(join(DATA, 'aida.db')), secure: false, page: (name) => readFile(join(ROOT, 'admin', name)) });

// Other shops' photos, for testing only. They live outside public/, so they can never go online with the site.
async function sampleFile(path) {
  if (path === '/samples.json' && existsSync(join(ROOT, 'samples.json'))) return new Response(await readFile(join(ROOT, 'samples.json')), { headers: { 'content-type': 'application/json', 'cache-control': 'no-cache' } });
  const name = /^\/samples\/(mock-[\w-]+\.jpg)$/.exec(path)?.[1];
  return name ? new Response(await readFile(join(ROOT, '..', '3d-test', 'photos', name)), { headers: { 'content-type': 'image/jpeg' } }) : null;
}

// iPhones only play a video when the server can send it in parts.
function part(data, range, type) {
  const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(range) ?? [], start = Number(from), end = Math.min(to ? Number(to) : Infinity, data.length - 1);
  if (from === undefined || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${data.length}` } });
  return new Response(data.subarray(start, end + 1), { status: 206, headers: { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${data.length}` } });
}

async function publicFile(path, range) {
  const file = resolve(PUBLIC, `.${path === '/' ? '/index.html' : path}`), type = TYPES[extname(file)];
  if (!type || !file.startsWith(PUBLIC + sep)) return null;
  try {
    const data = await readFile(file);
    return range && type === 'video/mp4' ? part(data, range, type) : new Response(data, { headers: { 'content-type': type, 'cache-control': 'no-cache', ...(type === 'video/mp4' && { 'accept-ranges': 'bytes' }) } });
  } catch { return null; }
}

const serve = (adminAllowed) => createServer(async (req, res) => {
  let answer;
  try {
    const url = new URL(`http://${req.headers.host}${req.url}`), sends = !['GET', 'HEAD'].includes(req.method);
    const request = new Request(url, { method: req.method, headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'), ...(sends && { body: req, duplex: 'half' }) });
    const closed = !adminAllowed && url.pathname.startsWith(`/${settings.adminPath}`);
    answer = closed ? null : (await handle(request, req.socket.remoteAddress)) ?? (sends ? null : (await sampleFile(url.pathname)) ?? (await publicFile(decodeURIComponent(url.pathname), req.headers.range)));
  } catch (error) { console.error(error.message); answer = new Response('Something went wrong', { status: 500 }); }
  answer ??= new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });
  res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(Buffer.from(await answer.arrayBuffer()));
});
serve(true).listen(PORT, '127.0.0.1', () => console.log(`Aida Florist: http://localhost:${PORT}`));
const phonePorts = process.argv.find((a) => a.startsWith('--phone='))?.slice(8).split(',').map(Number) ?? [];
for (const port of phonePorts) serve(false).listen(port, '0.0.0.0', () => console.log(`For phones on this Wi-Fi: port ${port}, shop pages only`));
