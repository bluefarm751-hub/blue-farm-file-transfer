const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
// -----------------------------------------------------------
// CORS + Cache headers (helps mobile browsers)
// -----------------------------------------------------------
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  // Prevent stale API responses on mobile
  if (req.path.startsWith('/users') || req.path.startsWith('/inbox') || req.path.startsWith('/outbox')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// -----------------------------------------------------------
// Serve static files from multiple possible directories
// -----------------------------------------------------------
const possibleRoots = [
  __dirname,                         // same folder as server.js
  path.join(__dirname, 'public')     // 'public' subfolder
];

// Function to find a file in any root
function findFile(file) {
  for (const root of possibleRoots) {
    const fullPath = path.join(root, file);
    if (fs.existsSync(fullPath)) {
      return fullPath;
    }
  }
  return null;
}

// Serve static files (CSS, JS, images) from the first root that contains them
// We'll use a custom middleware to try each root
app.use((req, res, next) => {
  // Skip if not a static asset request (like /upload, /inbox etc.)
  const apiPrefixes = ['/upload', '/inbox', '/outbox', '/delete', '/download', '/voice', '/print', '/upload-progress', '/files', '/login', '/change-password', '/users'];
  if (apiPrefixes.some(p => req.path.startsWith(p))) {
    return next();
  }
  // Try to serve static file from each root
  for (const root of possibleRoots) {
    const filePath = path.join(root, req.path);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      return res.sendFile(filePath);
    }
  }
  // If not found, proceed to next middleware (like 404)
  next();
});

// -----------------------------------------------------------
// Root route: serve index.html
// -----------------------------------------------------------
app.get('/', (req, res) => {
  const indexPath = findFile('index.html');
  if (indexPath) {
    res.sendFile(indexPath);
  } else {
    res.status(404).send(`
      <h1>index.html not found</h1>
      <p>Please place <code>index.html</code> in the same folder as <code>server.js</code>, or inside a <code>public</code> subfolder.</p>
    `);
  }
});

// =====================================
// USERS / LOGIN SYSTEM
// =====================================

const usersFile = path.join(__dirname, 'database', 'users.json');
const usersDir = path.dirname(usersFile);

if (!fs.existsSync(usersDir)) fs.mkdirSync(usersDir, { recursive: true });
if (!fs.existsSync(usersFile)) {
  fs.writeFileSync(usersFile, JSON.stringify([
    { id: 'admin1', name: 'Admin 1', password: '12345' },
    { id: 'admin2', name: 'Admin 2', password: '12345' },
    { id: 'farm1', name: 'Farm Office', password: '12345' }
  ], null, 2));
}

function loadUsers() {
  try {
    const raw = fs.readFileSync(usersFile, 'utf8');
    return raw.trim() === '' ? [] : JSON.parse(raw);
  } catch (e) { return []; }
}

function saveUsers(users) {
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
}

function userNameFor(id) {
  const users = loadUsers();
  const found = users.find(u => u.id === id);
  return found ? found.name : id;
}

app.use(express.json());

app.post('/login', (req, res) => {
  const { id, password } = req.body || {};
  if (!id || !password) {
    return res.status(400).json({ success: false, message: 'ID and password are required.' });
  }
  const users = loadUsers();
  const user = users.find(u => u.id.toLowerCase() === String(id).toLowerCase() && u.password === password);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Invalid ID or password.' });
  }
  res.json({ success: true, id: user.id, name: user.name });
});

app.post('/change-password', (req, res) => {
  const { id, oldPassword, newPassword } = req.body || {};
  if (!id || !oldPassword || !newPassword) {
    return res.status(400).json({ success: false, message: 'All fields are required.' });
  }
  if (String(newPassword).length < 4) {
    return res.status(400).json({ success: false, message: 'New password must be at least 4 characters.' });
  }
  const users = loadUsers();
  const user = users.find(u => u.id === id);
  if (!user || user.password !== oldPassword) {
    return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
  }
  user.password = newPassword;
  saveUsers(users);
  res.json({ success: true, message: 'Password updated.' });
});

app.get('/users', (req, res) => {
  const users = loadUsers();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.json(users.map(u => ({ id: u.id, name: u.name })));
});

// =====================================
// THE REST OF YOUR APP (upload, inbox, outbox etc.)
// =====================================

// Uploads folder & inbox.json (single store; "from" tags who sent each item)
const uploadFolder = path.join(__dirname, 'uploads');
const inboxFile = path.join(__dirname, 'inbox.json');

if (!fs.existsSync(uploadFolder)) fs.mkdirSync(uploadFolder, { recursive: true });
if (!fs.existsSync(inboxFile)) fs.writeFileSync(inboxFile, '[]');

function loadInbox() {
  try {
    const raw = fs.readFileSync(inboxFile, 'utf8');
    return raw.trim() === '' ? [] : JSON.parse(raw);
  } catch (e) { return []; }
}

function saveInbox(inbox) {
  fs.writeFileSync(inboxFile, JSON.stringify(inbox, null, 2));
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadFolder),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 100000) + '-' + file.originalname;
    cb(null, unique);
  }
});
const upload = multer({ storage });

app.post('/upload', upload.fields([
  { name: 'files', maxCount: 20 },
  { name: 'voice', maxCount: 1 }
]), (req, res) => {
  try {
    let inbox = loadInbox();
    const message = req.body.message || '';
    const replyTo = req.body.replyTo || '';
    const userId = req.body.userId || 'unknown';
    const to = (req.body.to || '').trim(); // '' = everyone
    const files = req.files?.files || [];
    const voices = req.files?.voice || [];

    const makeId = () => Date.now() + '-' + Math.round(Math.random() * 100000);

    if (message.trim()) {
      const item = { id: makeId(), type: 'message', message, from: userId, to, date: new Date() };
      if (replyTo.trim()) item.replyTo = replyTo.trim().slice(0, 300);
      inbox.unshift(item);
    }
    files.forEach(f => inbox.unshift({ id: makeId(), type: 'file', name: f.filename, originalName: f.originalname, from: userId, to, date: new Date() }));
    voices.forEach(f => inbox.unshift({ id: makeId(), type: 'voice', name: f.filename, originalName: 'Voice Message', from: userId, to, date: new Date() }));

    saveInbox(inbox);
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: 'Upload failed' });
  }
});

function enrich(item) {
  return Object.assign({}, item, {
    fromName: userNameFor(item.from || 'unknown'),
    toName: item.to ? userNameFor(item.to) : 'Everyone'
  });
}

// Items *received by* the given user (sent by anyone else)
app.get('/inbox', (req, res) => {
  const userId = req.query.userId || null;
  const all = loadInbox();
  if (!userId) return res.json(all.map(enrich));
  res.json(all.filter(item => {
    if ((item.from || 'unknown') === userId) return false;      // never show my own items
    if (!item.to) return true;                                  // broadcast
    return String(item.to) === String(userId);                  // direct message to me
  }).map(enrich));
});

// Items *sent by* the given user (their own outgoing items)
app.get('/outbox', (req, res) => {
  const userId = req.query.userId || null;
  const all = loadInbox();
  if (!userId) return res.json([]);
  res.json(all.filter(item => (item.from || 'unknown') === userId).map(enrich));
});

app.get('/files', (req, res) => {
  fs.readdir(uploadFolder, (err, files) => {
    if (err) return res.json([]);
    const data = files.map(f => {
      const p = path.join(uploadFolder, f);
      const stats = fs.statSync(p);
      let original = f;
      const parts = f.split('-');
      if (parts.length >= 3) original = parts.slice(2).join('-');
      return { name: f, originalName: original, date: stats.mtime, size: stats.size };
    });
    res.json(data);
  });
});

app.get('/download/:filename', (req, res) => {
  const safe = path.basename(decodeURIComponent(req.params.filename));
  const file = path.join(uploadFolder, safe);
  if (!fs.existsSync(file)) return res.status(404).send('File not found');
  res.download(file, safe);
});

const VOICE_MIME_TYPES = {
  '.webm': 'audio/webm',
  '.mp4': 'audio/mp4',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.wav': 'audio/wav'
};

app.get('/voice/:filename', (req, res) => {
  const safe = path.basename(decodeURIComponent(req.params.filename));
  const file = path.join(uploadFolder, safe);
  if (!fs.existsSync(file)) return res.status(404).send('Voice not found');
  const stat = fs.statSync(file);
  const ext = path.extname(safe).toLowerCase();
  const contentType = VOICE_MIME_TYPES[ext] || 'audio/webm';
  res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' });
  fs.createReadStream(file).pipe(res);
});

app.get('/print/:filename', (req, res) => {
  const safe = path.basename(decodeURIComponent(req.params.filename));
  const file = path.join(uploadFolder, safe);
  if (!fs.existsSync(file)) return res.status(404).send('File not found');
  res.sendFile(file);
});

app.get('/view/:filename', (req, res) => {
  const safe = path.basename(decodeURIComponent(req.params.filename));
  const file = path.join(uploadFolder, safe);
  if (!fs.existsSync(file)) return res.status(404).send('File not found');
  res.sendFile(file);
});

app.delete('/delete/:filename', (req, res) => {
  const safe = path.basename(decodeURIComponent(req.params.filename));
  const file = path.join(uploadFolder, safe);

  // Also remove the matching entry from inbox.json (works for messages too, keyed by id)
  let inbox = loadInbox();
  inbox = inbox.filter(item => item.name !== safe);
  saveInbox(inbox);

  if (!fs.existsSync(file)) return res.json({ success: true, message: 'Entry removed' });
  fs.unlink(file, err => {
    if (err) return res.json({ success: false, message: 'Delete failed' });
    res.json({ success: true });
  });
});

app.delete('/delete-item/:id', (req, res) => {
  let inbox = loadInbox();
  const item = inbox.find(i => String(i.id) === String(req.params.id));
  inbox = inbox.filter(i => String(i.id) !== String(req.params.id));
  saveInbox(inbox);
  if (item && item.name) {
    const file = path.join(uploadFolder, item.name);
    if (fs.existsSync(file)) fs.unlink(file, () => {});
  }
  res.json({ success: true });
});

app.delete('/delete-all', (req, res) => {
  const userId = req.query.userId || null;
  let inbox = loadInbox();

  // Only remove the items this user can actually see (their own sends + items addressed to them)
  const mine = userId
    ? inbox.filter(i => (i.from || 'unknown') === userId || !i.to || String(i.to) === String(userId))
    : inbox;
  const keep = inbox.filter(i => !mine.includes(i));
  saveInbox(keep);

  const stillUsed = new Set(keep.filter(i => i.name).map(i => i.name));
  mine.filter(i => i.name && !stillUsed.has(i.name)).forEach(i => {
    const p = path.join(uploadFolder, i.name);
    if (fs.existsSync(p)) { try { fs.unlinkSync(p); } catch (e) { /* ignore */ } }
  });

  res.json({ success: true, deleted: mine.length });
});

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ success: false, message: 'Server error' });
});

// -----------------------------------------------------------
// START
// -----------------------------------------------------------
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
=====================================
 BLUE FARM FILE TRANSFER SERVER
=====================================
Local: http://localhost:${PORT}
Server is running...
=====================================
`);
});
