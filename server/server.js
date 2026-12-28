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

let data = { tasks: [], status: {}, presence: {}, commands: {}, speech: {}, layout: null, layoutVersions: [] };
/* Live alignment seed (2026-12-28): only fills empty state, never
   overwrites Hermes/user data. Token auth/Tailscale/backup live in
   Hermes local commits; this seed does not change the API shape. */
try {
  const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'live-seed.json'), 'utf8'));
  if (!data.tasks.length && Array.isArray(seed.tasks)) data.tasks = seed.tasks;
  if (!Object.keys(data.status).length && seed.status) {
    const now = new Date().toISOString();
    Object.keys(seed.status).forEach((who) => {
      data.status[who] = { quota: seed.status[who].quota, working: !!seed.status[who].working,
        quotaUpdated: now, heartbeat: now, updated: now };
    });
  }
  if (!data.layout && seed.layout) data.layout = seed.layout;
} catch (e) {}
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
/* re-apply Live seed to any still-empty fields after loading data.json */
try {
  const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'live-seed.json'), 'utf8'));
  if (!data.tasks.length && Array.isArray(seed.tasks)) data.tasks = seed.tasks;
  if (!data.layout && seed.layout) data.layout = seed.layout;
  if (!Object.keys(data.status || {}).length && seed.status) {
    const now = new Date().toISOString(); data.status = {};
    Object.keys(seed.status).forEach((who) => { data.status[who] = {
      quota: seed.status[who].quota, working: !!seed.status[who].working,
      quotaUpdated: now, heartbeat: now, updated: now }; });
  }
} catch (e) {}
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
    /* who: ceo | leo (coo accepted as alias for leo, stored under leo).
       Quota update: {who, quota, working} sets quota + quotaUpdated.
       Heartbeat-only: {who, working, heartbeat:true} (or no quota field)
       refreshes working + heartbeat timestamp WITHOUT touching quota or
       quotaUpdated, so the health bar age stays honest during long tasks. */
    const who = b.who === 'coo' ? 'leo' : b.who;
    if (who && ['ceo', 'leo'].includes(who)) {
      const now = new Date().toISOString();
      const prev = data.status[who] || {};
      const heartbeatOnly = b.heartbeat === true || typeof b.quota !== 'number';
      data.status[who] = {
        quota: heartbeatOnly
          ? (typeof prev.quota === 'number' ? prev.quota : null)
          : Math.max(0, Math.min(100, b.quota)),
        working: !!b.working,
        quotaUpdated: heartbeatOnly ? (prev.quotaUpdated || prev.updated || null) : now,
        heartbeat: now,
        updated: heartbeatOnly ? (prev.updated || prev.quotaUpdated || null) : now,
      };
      save();
    }
    return sendJson(res, 200, data.status);
  }

  /* Speech: only when a Muse truly wants to say something (Leo's rule).
     POST /api/speech {who:'ceo'|'coo', text, seconds} — bubble shows for
     `seconds` (1-30, default 5) then expires. The page never generates
     canned dialogue; no speech posted = no bubble. */
  if (url.pathname === '/api/speech' && req.method === 'GET') {
    data.speech = data.speech || {};
    const now = Date.now();
    const view = {};
    ['ceo', 'coo'].forEach((who) => {
      const e = data.speech[who];
      view[who] = (e && Date.parse(e.expiresAt) > now) ? e : null;
    });
    return sendJson(res, 200, view);
  }
  if (url.pathname === '/api/speech' && req.method === 'POST') {
    const b = await readBody(req);
    const who = b.who === 'leo' ? 'coo' : b.who;
    const text = String(b.text || '').trim().slice(0, 200);
    if (!['ceo', 'coo'].includes(who) || !text)
      return sendJson(res, 400, { ok: false, error: 'who (ceo|coo) and text required' });
    const seconds = Math.max(1, Math.min(30,
      typeof b.seconds === 'number' ? b.seconds : 5));
    data.speech = data.speech || {};
    data.speech[who] = {
      text, seconds,
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      updated: new Date().toISOString(),
      expiresAt: new Date(Date.now() + seconds * 1000).toISOString(),
    };
    save();
    return sendJson(res, 200, { ok: true, speech: data.speech[who] });
  }

  if (url.pathname === '/api/command' && req.method === 'GET')
    return sendJson(res, 200, data.commands || {});
  if (url.pathname === '/api/command' && req.method === 'POST') {
    const b = await readBody(req);
    const commands = ['desk', 'meeting', 'coffee', 'ceo', 'coo', 'wave', 'idle', 'routine'];
    if (['ceo', 'coo'].includes(b.who) && commands.includes(b.command)) {
      data.commands = data.commands || {};
      data.commands[b.who] = {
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
/* Live sync: WebSocket push, polling remains fallback. */
try{require('./ws').attach(server,()=>({commands:data.commands||[],quota:data.quota||data.status||null,tasks:data.tasks||[],speech:data.speech||null}));}catch(e){console.error('ws push disabled',e.message);}
