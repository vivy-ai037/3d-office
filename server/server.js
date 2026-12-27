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

let data = { tasks: [], status: {}, presence: {}, commands: {}, layout: null, layoutVersions: [] };
/* multiplayer build-mode edit lock: one editor at a time, heartbeat-kept,
   expires after LAYOUT_LOCK_TTL_MS (default 15s) without a heartbeat */
const LOCK_TTL_MS = Number(process.env.LAYOUT_LOCK_TTL_MS) || 15000;
let layoutLock = null; /* { clientId, name, expiresAt } — memory only */
function currentLock() {
  if (layoutLock && layoutLock.expiresAt <= Date.now()) layoutLock = null;
  return layoutLock;
}
function lockView() {
  const lock = currentLock();
  return lock ? { locked: true, holder: { clientId: lock.clientId, name: lock.name },
    expiresAt: new Date(lock.expiresAt).toISOString() } : { locked: false, holder: null };
}
function lockBlocks(clientId) {
  const lock = currentLock();
  return !!lock && lock.clientId !== clientId;
}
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

  if (url.pathname === '/api/layout/lock' && req.method === 'GET')
    return sendJson(res, 200, lockView());
  if (url.pathname === '/api/layout/lock' && req.method === 'POST') {
    const b = await readBody(req);
    const clientId = String(b.clientId || '').slice(0, 64);
    const name = String(b.name || '訪客').slice(0, 40);
    if (!clientId) return sendJson(res, 400, { ok: false, error: 'clientId required' });
    const lock = currentLock();
    if (b.action === 'acquire' || b.action === 'heartbeat') {
      if (!lock || lock.clientId === clientId) {
        layoutLock = { clientId, name, expiresAt: Date.now() + LOCK_TTL_MS };
        return sendJson(res, 200, Object.assign({ ok: true, mine: true }, lockView()));
      }
      return sendJson(res, 200, Object.assign({ ok: false, mine: false }, lockView()));
    }
    if (b.action === 'release') {
      if (lock && lock.clientId === clientId) layoutLock = null;
      return sendJson(res, 200, Object.assign({ ok: true }, lockView()));
    }
    return sendJson(res, 400, { ok: false, error: 'unknown action' });
  }
  if (url.pathname === '/api/layout' && req.method === 'GET')
    return sendJson(res, 200, { layout: data.layout || null,
      versions: (data.layoutVersions || []).map((v) => v.savedAt) });
  if (url.pathname === '/api/layout' && req.method === 'POST') {
    const b = await readBody(req);
    if (lockBlocks(String(b.clientId || '')))
      return sendJson(res, 409, Object.assign({ ok: false, error: 'layout locked' }, lockView()));
    const layout = b.layout;
    if (layout && typeof layout === 'object' && Array.isArray(layout.items) &&
        layout.floors && typeof layout.floors === 'object' &&
        layout.walls && typeof layout.walls === 'object' &&
        JSON.stringify(layout).length < 900000) {
      data.layoutVersions = data.layoutVersions || [];
      if (data.layout) {
        data.layoutVersions.push({ savedAt: new Date().toISOString(), layout: data.layout });
        data.layoutVersions = data.layoutVersions.slice(-20);
      }
      data.layout = layout;
      save();
      return sendJson(res, 200, { ok: true,
        versions: data.layoutVersions.map((v) => v.savedAt) });
    }
    return sendJson(res, 400, { ok: false, error: 'invalid layout' });
  }
  if (url.pathname === '/api/layout/restore' && req.method === 'POST') {
    const b = await readBody(req);
    if (lockBlocks(String(b.clientId || '')))
      return sendJson(res, 409, Object.assign({ ok: false, error: 'layout locked' }, lockView()));
    const versions = data.layoutVersions || [];
    if (!versions.length) return sendJson(res, 404, { ok: false, error: 'no versions' });
    let idx = versions.length - 1;
    if (typeof b.index === 'number' && versions[b.index]) idx = b.index;
    if (b.savedAt) {
      const found = versions.findIndex((v) => v.savedAt === b.savedAt);
      if (found >= 0) idx = found;
    }
    const restored = versions[idx].layout;
    if (data.layout) {
      versions.push({ savedAt: new Date().toISOString(), layout: data.layout });
      data.layoutVersions = versions.slice(-20);
    }
    data.layout = restored;
    save();
    return sendJson(res, 200, { ok: true, layout: data.layout,
      versions: data.layoutVersions.map((v) => v.savedAt) });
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
