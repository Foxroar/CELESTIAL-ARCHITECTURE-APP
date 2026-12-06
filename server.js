import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import reading from './api/reading.js';
import natal from './api/natal.js';
import synastry from './api/synastry.js';
import places from './api/places.js';

const routes = { '/api/reading': reading, '/api/natal': natal, '/api/places': places, '/api/synastry': synastry };

const assets = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/birth-date.js': ['birth-date.js', 'text/javascript'],
  '/celestial-portrait.js': ['celestial-portrait.js', 'text/javascript'],
  '/birthplace.js': ['birthplace.js', 'text/javascript'],
  '/convergence.js': ['convergence.js', 'text/javascript'],
  '/chronosphere.js': ['chronosphere.js', 'text/javascript'],
  '/styles.css': ['styles.css', 'text/css'],
  '/chronosphere-nebula.webp': ['chronosphere-nebula.webp', 'image/webp'],
  '/basalt.webp': ['basalt.webp', 'image/webp'],
};

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (Object.hasOwn(routes, path)) {
    await routes[path](req, res);
    return;
  }
  if (!Object.hasOwn(assets, path)) {
    res.writeHead(404).end('Page unavailable.');
    return;
  }
  const [file, type] = assets[path];
  try {
    const bytes = await readFile(new URL('./public/' + file, import.meta.url));
    res.writeHead(200, { 'Content-Type': type.startsWith('image/') ? type : type + '; charset=utf-8' }).end(bytes);
  } catch {
    res.writeHead(500).end('Page unavailable.');
  }
}).listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
