/*
  lib/codes.js - makes and checks the 6-digit reset codes.

  The server does not keep a database. Instead it gives the browser a signed
  "token" that contains the email, the time limit and a fingerprint of the code.
  Only this server knows CODE_SECRET, so nobody can make a valid token alone.
  When the user types the code, the server checks it against the token.
*/
const crypto = require('crypto');

function secret() {
  const s = process.env.CODE_SECRET;
  if (!s || s.length < 16) throw new Error('CODE_SECRET is missing or shorter than 16 characters');
  return s;
}
function sign(text) {
  return crypto.createHmac('sha256', secret()).update(text).digest('base64url');
}
function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function normalize(email) {
  return String(email || '').trim().toLowerCase();
}
function isEmail(text) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) && text.length <= 254;
}
function minutes() {
  const m = Number(process.env.CODE_MINUTES);
  return m > 0 ? m : 10;
}

// a random 6-digit code such as "042917"
function makeCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

function makeToken(email, code) {
  const exp = Date.now() + minutes() * 60000;
  const payload = Buffer.from(JSON.stringify({ e: email, x: exp, h: sign('code|' + email + '|' + code + '|' + exp) })).toString('base64url');
  return payload + '.' + sign('token|' + payload);
}

// returns { ok: true } or { ok: false, reason: 'invalid' | 'expired' | 'wrong' }
function checkToken(token, email, code) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2 || !same(sign('token|' + parts[0]), parts[1])) return { ok: false, reason: 'invalid' };
  let data;
  try { data = JSON.parse(Buffer.from(parts[0], 'base64url').toString()); } catch (e) { return { ok: false, reason: 'invalid' }; }
  if (data.e !== email) return { ok: false, reason: 'invalid' };
  if (Date.now() > data.x) return { ok: false, reason: 'expired' };
  if (!/^\d{6}$/.test(String(code))) return { ok: false, reason: 'wrong' };
  if (!same(sign('code|' + email + '|' + code + '|' + data.x), data.h)) return { ok: false, reason: 'wrong' };
  return { ok: true };
}

// small helpers for the API files
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

module.exports = { normalize, isEmail, makeCode, makeToken, checkToken, send, minutes };
