// House of Evil — Family Board server
// Built-in Node modules only. No dependencies.
//
// State lives server-side in data/messages.json, so every visitor
// reads and writes the SAME list of messages — not a per-copy store.

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8377;
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'messages.json');
const YARD_FILE = path.join(DATA_DIR, 'yard.json');
const INDEX_FILE = path.join(ROOT, 'public', 'index.html');
const YARD_PAGE_FILE = path.join(ROOT, 'public', 'yard.html');

// Build Yard: a shared 20 x 14 plot. Every visitor reads and writes the
// SAME yard, held server-side in yard.json — pieces live on the server,
// not in anybody's copy of the page.
const YARD_WIDTH = 20;
const YARD_HEIGHT = 14;
const PIECE_TYPES = ['BLOCK', 'WALL', 'DOOR', 'TV', 'SIGN', 'LIGHT'];
const PIECE_COLORS = ['#d4a017', '#c0392b', '#2471a3', '#1e8449', '#7d3c98', '#d6336c', '#e8e2d4', '#5d6d7e'];

function loadMessages() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    console.error('Could not read messages file:', err.message);
    return [];
  }
}

function saveMessages(messages) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(messages, null, 2) + '\n', 'utf8');
}

function loadYard() {
  try {
    const raw = fs.readFileSync(YARD_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    console.error('Could not read yard file:', err.message);
    return [];
  }
}

function saveYard(pieces) {
  fs.mkdirSync(path.dirname(YARD_FILE), { recursive: true });
  fs.writeFileSync(YARD_FILE, JSON.stringify(pieces, null, 2) + '\n', 'utf8');
}

// Read and parse a JSON request body (with the same size guard the
// board uses). Calls back with the parsed object, or sends a 400.
function readJsonBody(req, res, cb) {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 64 * 1024) req.destroy(); // basic size guard
  });
  req.on('end', () => {
    let payload;
    try {
      payload = JSON.parse(body || '{}');
    } catch {
      sendJson(res, 400, { error: 'Body must be JSON.' });
      return;
    }
    cb(payload);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  // Board page
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    fs.readFile(INDEX_FILE, (err, data) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Board page missing.');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': data.length,
      });
      res.end(data);
    });
    return;
  }

  // Read all messages
  if (req.method === 'GET' && url.pathname === '/api/messages') {
    sendJson(res, 200, loadMessages());
    return;
  }

  // Post a message: {name, text} -> appends {name, text, time}
  if (req.method === 'POST' && url.pathname === '/api/messages') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 64 * 1024) req.destroy(); // basic size guard
    });
    req.on('end', () => {
      let payload;
      try {
        payload = JSON.parse(body || '{}');
      } catch {
        sendJson(res, 400, { error: 'Body must be JSON.' });
        return;
      }
      const name = String(payload.name || '').trim();
      const text = String(payload.text || '').trim();
      if (!name || !text) {
        sendJson(res, 400, { error: 'Both "name" and "text" are required.' });
        return;
      }
      const message = {
        name: name.slice(0, 60),
        text: text.slice(0, 2000),
        time: new Date().toISOString(),
      };
      const messages = loadMessages();
      messages.push(message);
      saveMessages(messages);
      sendJson(res, 201, message);
    });
    return;
  }

  // Build Yard page
  if (req.method === 'GET' && url.pathname === '/yard') {
    fs.readFile(YARD_PAGE_FILE, (err, data) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Yard page missing.');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': data.length,
      });
      res.end(data);
    });
    return;
  }

  // Read all yard pieces
  if (req.method === 'GET' && url.pathname === '/api/yard') {
    sendJson(res, 200, loadYard());
    return;
  }

  // Place a piece: {name, type, color, x, y}
  // An occupied cell can only be replaced by its owner's own piece.
  if (req.method === 'POST' && url.pathname === '/api/yard/place') {
    readJsonBody(req, res, (payload) => {
      const name = String(payload.name || '').trim().slice(0, 60);
      const type = String(payload.type || '').trim().toUpperCase();
      const color = String(payload.color || '').trim().toLowerCase();
      const x = Number(payload.x);
      const y = Number(payload.y);
      if (!name) {
        sendJson(res, 400, { error: 'A "name" is required.' });
        return;
      }
      if (!PIECE_TYPES.includes(type)) {
        sendJson(res, 400, { error: '"type" must be one of: ' + PIECE_TYPES.join(', ') + '.' });
        return;
      }
      if (!PIECE_COLORS.includes(color)) {
        sendJson(res, 400, { error: '"color" must be one of the yard colours.' });
        return;
      }
      if (!Number.isInteger(x) || !Number.isInteger(y) ||
          x < 0 || x >= YARD_WIDTH || y < 0 || y >= YARD_HEIGHT) {
        sendJson(res, 400, { error: `"x" must be 0-${YARD_WIDTH - 1} and "y" must be 0-${YARD_HEIGHT - 1}.` });
        return;
      }
      const pieces = loadYard();
      const existing = pieces.find((p) => p.x === x && p.y === y);
      if (existing && existing.name !== name) {
        sendJson(res, 409, { error: `That cell is taken by ${existing.name}.` });
        return;
      }
      const piece = { name, type, color, x, y };
      const idx = pieces.findIndex((p) => p.x === x && p.y === y);
      if (idx >= 0) pieces[idx] = piece; else pieces.push(piece);
      saveYard(pieces);
      sendJson(res, 201, piece);
    });
    return;
  }

  // Remove a piece: {name, x, y} — only the piece's owner can remove it.
  if (req.method === 'POST' && url.pathname === '/api/yard/remove') {
    readJsonBody(req, res, (payload) => {
      const name = String(payload.name || '').trim().slice(0, 60);
      const x = Number(payload.x);
      const y = Number(payload.y);
      if (!name || !Number.isInteger(x) || !Number.isInteger(y)) {
        sendJson(res, 400, { error: '"name", "x" and "y" are required.' });
        return;
      }
      const pieces = loadYard();
      const idx = pieces.findIndex((p) => p.x === x && p.y === y);
      if (idx < 0) {
        sendJson(res, 404, { error: 'There is no piece on that cell.' });
        return;
      }
      if (pieces[idx].name !== name) {
        sendJson(res, 403, { error: `That piece belongs to ${pieces[idx].name} — only they can remove it.` });
        return;
      }
      const removed = pieces.splice(idx, 1)[0];
      saveYard(pieces);
      sendJson(res, 200, removed);
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found.');
});

server.listen(PORT, () => {
  console.log(`House of Evil — Family Board listening on http://localhost:${PORT}`);
});
