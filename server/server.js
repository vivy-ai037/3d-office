#!/usr/bin/env node
/* 3D Office server: static files + shared tasks, live status, presence,
   and COO control commands.
   Zero dependencies. Run: node server/server.js  (PORT env, default 8787)
   Data persists to server/data.json. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_FILE = path.join(__dirname, 'data.json');
const PORT = process.env.PORT || 8787;

let data = { tasks: [], status: {}, presence: {}, commands: {} };
try { data = Object.assign(data, JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))); } catch (e) {}
function save() { fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2)); }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript',
  '.json': 'application/json', '.b64': 'text/plain', '.glb': 'model/gltf-binary',
  '.md': 'text/plain; charset=utf-8', '.css': 'text/css' };

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve) => {
    let chunks = '';
    req.on('data', (c) => { chunks += c; if (chunks.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(chunks || '{}')); } catch (e) { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') return sendJson(res, 204, {});

  if (url.pathname === '/api/health') return sendJson(res, 200, { ok: true });

  if (url.pathname === '/api/tasks' && req.method === 'GET')
    return sendJson(res, 200, { tasks: data.tasks });
  if (url.pathname === '/api/tasks' && req.method === 'POST') {
    const b = await readBody(req);
    if (b.action === 'add' && b.text) {
      data.tasks.unshift({ id: Date.now().toString(36), text: String(b.text).slice(0, 200), status: 'todo' });
    } else if (b.action === 'setStatus' && b.id) {
      const t = data.tasks.find((x) => x.id === b.id);
      if (t && ['todo', 'doing', 'done'].includes(b.status)) t.status = b.status;
    } else if (b.action === 'delete' && b.id) {
      data.tasks = data.tasks.filter((x) => x.id !== b.id);
    } else if (b.action === 'replace' && Array.isArray(b.tasks)) {
      data.tasks = b.tasks.slice(0, 200);
    }
    save();
    return sendJson(res, 200, { tasks: data.tasks });
  }

  if (url.pathname === '/api/status' && req.method === 'GET')
    return sendJson(res, 200, data.status);
  if (url.pathname === '/api/status' && req.method === 'POST') {
    const b = await readBody(req);
    if (b.who && ['ceo', 'leo'].includes(b.who)) {
      data.status[b.who] = {
        quota: typeof b.quota === 'number' ? Math.max(0, Math.min(100, b.quota)) : null,
        working: !!b.working,
        updated: new Date().toISOString(),
      };
      save();
    }
    return sendJson(res, 200, data.status);
  }

  if (url.pathname === '/api/command' && req.method === 'GET')
    return sendJson(res, 200, data.commands || {});
  if (url.pathname === '/api/command' && req.method === 'POST') {
    const b = await readBody(req);
    const commands = ['desk', 'meeting', 'coffee', 'ceo', 'wave', 'idle', 'routine'];
    if (b.who === 'coo' && commands.includes(b.command)) {
      data.commands = data.commands || {};
      data.commands.coo = {
        command: b.command,
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        updated: new Date().toISOString(),
      };
      save();
    }
    return sendJson(res, 200, data.commands || {});
  }

  if (url.pathname === '/api/presence' && req.method === 'POST') {
    const b = await readBody(req);
    const id = String(b.id || '').slice(0, 64);
    const name = String(b.name || '訪客').slice(0, 40);
    if (id) data.presence[id] = { name, seen: Date.now() };
    const cutoff = Date.now() - 30000;
    Object.keys(data.presence).forEach((k) => {
      if (data.presence[k].seen < cutoff) delete data.presence[k];
    });
    return sendJson(res, 200, { people: Object.values(data.presence).map((p) => p.name) });
  }

  /* static files */
  let filePath = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(filePath, (err, content) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(content);
  });
});
server.listen(PORT, () => console.log('3D Office server on http://localhost:' + PORT));
