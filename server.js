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
const INDEX_FILE = path.join(ROOT, 'public', 'index.html');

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

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found.');
});

server.listen(PORT, () => {
  console.log(`House of Evil — Family Board listening on http://localhost:${PORT}`);
});
