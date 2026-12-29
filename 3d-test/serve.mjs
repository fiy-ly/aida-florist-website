// Tiny static server for the throwaway 3D test.
//   npm start      -> this computer only
//   npm run phone  -> also phones on the same Wi-Fi
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const onPhone = process.argv.includes('--phone');
const PORT = Number(process.env.PORT) || (onPhone ? 4174 : 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg' };

const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = resolve(ROOT, '.' + (path === '/' ? '/index.html' : path));
    const type = TYPES[extname(file)];
    if (!file.startsWith(ROOT + sep) || !type) throw new Error('not served');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

server.listen(PORT, onPhone ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`On this computer: http://localhost:${PORT}`);
  if (!onPhone) return;
  for (const list of Object.values(networkInterfaces()))
    for (const n of list)
      if (n.family === 'IPv4' && !n.internal) console.log(`On your phone:    http://${n.address}:${PORT}`);
});
