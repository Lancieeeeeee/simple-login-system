/*
  dev-server.js - runs the whole project on your own computer: npm start
  It shows the pages and also runs the two email functions in the api folder,
  the same way Vercel does online. Only Node.js is needed (no other packages
  are used here, except nodemailer when you send a real email).
*/
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// read the .env file (if there is one) into process.env
try {
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch (e) { /* no .env file: fine */ }

// for testing on your own computer, make a temporary secret if none is set
if (!process.env.CODE_SECRET) process.env.CODE_SECRET = crypto.randomBytes(24).toString('hex');

const PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon' };
const PUBLIC_JS = ['auth.js', 'script.js']; // the only .js files the browser may download
const routes = {
  '/api/send-code': require('./api/send-code'),
  '/api/verify-code': require('./api/verify-code')
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  // the two email functions
  if (routes[url.pathname]) {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 10000) req.destroy(); });
    req.on('end', () => {
      try { req.body = raw ? JSON.parse(raw) : {}; } catch (e) { req.body = {}; }
      routes[url.pathname](req, res);
    });
    return;
  }

  // the pages
  let name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  const ext = path.extname(name);
  const allowed = TYPES[ext] && !name.includes('..') && !name.includes('/') && (ext !== '.js' || PUBLIC_JS.includes(name));
  const file = path.join(__dirname, name);
  if (!allowed || !fs.existsSync(file)) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('Not found');
  }
  res.setHeader('Content-Type', TYPES[ext]);
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => {
  console.log('Simple Login System running at http://localhost:' + PORT);
  console.log(process.env.GMAIL_USER ? 'Emails will be sent from ' + process.env.GMAIL_USER : 'No Gmail settings: reset codes will be printed here in the terminal (test mode).');
});
