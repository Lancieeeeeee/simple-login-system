/*
  auth.js - Authentication and account management logic.

  IMPORTANT (read this):
  This is a BROWSER-ONLY demonstration. Everything is saved in localStorage /
  sessionStorage, which anybody can open and edit with the browser tools.
  It is good for learning, but it is NOT secure enough for a real system.
  A real system needs a server that checks logins, hashes passwords with
  Argon2id or bcrypt, enforces lockouts, and uses secure sessions.
*/

const Auth = (() => {
  // ---------- settings ----------
  const MAX_ATTEMPTS = 3;      // wrong passwords allowed before the lock
  const LOCK_SECONDS = 30;     // how long the lock lasts
  const MIN_PASSWORD = 8;      // minimum password length
  const ITERATIONS = 150000;   // PBKDF2 rounds (more rounds = slower to guess)

  // ---------- names of the things we save in the browser ----------
  const USERS_KEY = 'sl_users';       // localStorage: all accounts
  const ATTEMPTS_KEY = 'sl_attempts'; // localStorage: failed attempts and locks
  const SESSIONS_KEY = 'sl_sessions'; // localStorage: logins that are still valid
  const TOKEN_KEY = 'sl_token';       // sessionStorage: this tab's login token
  const FLASH_KEY = 'sl_flash';       // sessionStorage: one message for the next page

  // ---------- small storage helpers ----------
  function read(store, key, fallback) {
    try {
      const text = store.getItem(key);
      return text ? JSON.parse(text) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function write(store, key, value) {
    store.setItem(key, JSON.stringify(value));
  }

  // ---------- password hashing (Web Crypto API, PBKDF2 with a unique salt) ----------
  function toBase64(bytes) {
    let s = '';
    bytes.forEach((b) => (s += String.fromCharCode(b)));
    return btoa(s);
  }
  function fromBase64(text) {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  }

  function cryptoReady() {
    return !!(window.crypto && window.crypto.subtle);
  }

  async function hashPassword(password, salt, iterations) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' }, key, 256);
    return toBase64(new Uint8Array(bits));
  }

  // compares two texts without stopping at the first difference
  function sameText(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  async function makePasswordRecord(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16)); // a new salt for every password
    return { salt: toBase64(salt), iterations: ITERATIONS, hash: await hashPassword(password, salt, ITERATIONS) };
  }

  async function checkPassword(user, password) {
    const hash = await hashPassword(password, fromBase64(user.salt), user.iterations);
    return sameText(hash, user.hash);
  }

  // ---------- validation ----------
  function passwordProblem(password) {
    if (!password || password.length < MIN_PASSWORD) return 'Password must be at least ' + MIN_PASSWORD + ' characters.';
    return '';
  }
  function isEmail(text) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
  }
  function isUsername(text) {
    return /^[A-Za-z0-9_]{3,20}$/.test(text);
  }

  // ---------- accounts ----------
  function allUsers() {
    return read(localStorage, USERS_KEY, []);
  }
  function findUser(identifier) {
    const id = String(identifier || '').trim().toLowerCase();
    if (!id) return null;
    return allUsers().find((u) => u.username.toLowerCase() === id || u.email.toLowerCase() === id) || null;
  }
  function findByEmail(email) {
    const e = String(email || '').trim().toLowerCase();
    return allUsers().find((u) => u.email.toLowerCase() === e) || null;
  }

  // returns { ok: true } or { ok: false, field, message }
  async function register(data) {
    const fullName = String(data.fullName || '').trim();
    const username = String(data.username || '').trim();
    const email = String(data.email || '').trim();
    if (!fullName) return { ok: false, field: 'fullName', message: 'Full name is required.' };
    if (!username) return { ok: false, field: 'username', message: 'Username is required.' };
    if (!isUsername(username)) return { ok: false, field: 'username', message: 'Username must be 3 to 20 letters, numbers or underscores.' };
    if (!email) return { ok: false, field: 'email', message: 'Email address is required.' };
    if (!isEmail(email)) return { ok: false, field: 'email', message: 'Please type a valid email address.' };
    const pwProblem = passwordProblem(data.password);
    if (pwProblem) return { ok: false, field: 'password', message: pwProblem };
    if (data.password !== data.confirm) return { ok: false, field: 'confirm', message: 'Passwords do not match.' };

    const users = allUsers();
    if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) return { ok: false, field: 'username', message: 'That username is already taken.' };
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) return { ok: false, field: 'email', message: 'That email address is already registered.' };

    const record = await makePasswordRecord(data.password);
    users.push({ id: 'u' + Date.now() + Math.floor(Math.random() * 1000), fullName, username, email, createdAt: new Date().toISOString(), ...record });
    write(localStorage, USERS_KEY, users);
    return { ok: true };
  }

  async function saveNewPassword(user, newPassword) {
    const users = allUsers();
    const me = users.find((u) => u.id === user.id);
    Object.assign(me, await makePasswordRecord(newPassword));
    write(localStorage, USERS_KEY, users);
  }

  // Forgot password: demo only. A real system sends an email with a secret link.
  async function resetPassword(email, newPassword, confirm) {
    const user = findByEmail(email);
    if (!user) return { ok: false, message: 'We could not find that email address.' };
    const problem = passwordProblem(newPassword);
    if (problem) return { ok: false, message: problem };
    if (newPassword !== confirm) return { ok: false, message: 'Passwords do not match.' };
    await saveNewPassword(user, newPassword);
    clearAttempts(user);       // a new password also removes any lock
    dropSessionsOf(user.id);   // and logs the account out everywhere
    return { ok: true };
  }

  // Change password (user is logged in)
  async function changePassword(user, current, newPassword, confirm) {
    if (!current) return { ok: false, field: 'current', message: 'Please type your current password.' };
    if (!(await checkPassword(user, current))) return { ok: false, field: 'current', message: 'Current password is incorrect.' };
    const problem = passwordProblem(newPassword);
    if (problem) return { ok: false, field: 'new', message: problem };
    if (newPassword !== confirm) return { ok: false, field: 'confirm', message: 'New password and confirmation do not match.' };
    if (newPassword === current) return { ok: false, field: 'new', message: 'The new password must be different from the current one.' };
    await saveNewPassword(user, newPassword);
    return { ok: true };
  }

  // ---------- failed attempts and lock (3 tries, 30 seconds) ----------
  // The counter is saved per account. If the username does not exist we count
  // it by the typed name, so the screen behaves the same for real and fake names.
  function attemptKey(identifier) {
    const user = findUser(identifier);
    return user ? 'user:' + user.id : 'name:' + String(identifier || '').trim().toLowerCase();
  }
  function clearAttempts(userOrIdentifier) {
    const key = typeof userOrIdentifier === 'string' ? attemptKey(userOrIdentifier) : 'user:' + userOrIdentifier.id;
    const all = read(localStorage, ATTEMPTS_KEY, {});
    delete all[key];
    write(localStorage, ATTEMPTS_KEY, all);
  }
  // seconds left on the lock (0 = not locked)
  function lockSecondsLeft(identifier) {
    const entry = read(localStorage, ATTEMPTS_KEY, {})[attemptKey(identifier)];
    if (!entry || !entry.lockUntil) return 0;
    return Math.max(0, Math.ceil((entry.lockUntil - Date.now()) / 1000));
  }

  // Returns one of:
  //  { ok: true, user }
  //  { ok: false, reason: 'locked', secondsLeft }
  //  { ok: false, reason: 'wrong', remaining }
  //  { ok: false, reason: 'empty' }
  async function login(identifier, password) {
    if (!String(identifier || '').trim() || !password) return { ok: false, reason: 'empty' };

    const secondsLeft = lockSecondsLeft(identifier);
    if (secondsLeft > 0) return { ok: false, reason: 'locked', secondsLeft };

    const user = findUser(identifier);
    let correct = false;
    if (user) {
      correct = await checkPassword(user, password);
    } else {
      // do the same amount of work for a name that does not exist
      await hashPassword(password, new Uint8Array(16), ITERATIONS);
    }

    const key = attemptKey(identifier);
    const all = read(localStorage, ATTEMPTS_KEY, {});

    if (user && correct) {
      delete all[key];                       // a good login resets the counter
      write(localStorage, ATTEMPTS_KEY, all);
      return { ok: true, user: startSession(user) };
    }

    const entry = all[key] || { count: 0, lockUntil: 0 };
    entry.count += 1;
    if (entry.count >= MAX_ATTEMPTS) {
      entry.count = 0;                       // fresh 3 tries after the lock ends
      entry.lockUntil = Date.now() + LOCK_SECONDS * 1000;
      all[key] = entry;
      write(localStorage, ATTEMPTS_KEY, all);
      return { ok: false, reason: 'locked', secondsLeft: LOCK_SECONDS };
    }
    all[key] = entry;
    write(localStorage, ATTEMPTS_KEY, all);
    return { ok: false, reason: 'wrong', remaining: MAX_ATTEMPTS - entry.count };
  }

  // ---------- sessions (who is logged in) ----------
  function startSession(user) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const sessions = read(localStorage, SESSIONS_KEY, {});
    sessions[token] = { userId: user.id, loginAt: new Date().toISOString() };
    write(localStorage, SESSIONS_KEY, sessions);
    sessionStorage.setItem(TOKEN_KEY, token); // sessionStorage = cleared when the tab is closed
    return user;
  }
  function dropSessionsOf(userId) {
    const sessions = read(localStorage, SESSIONS_KEY, {});
    Object.keys(sessions).forEach((t) => { if (sessions[t].userId === userId) delete sessions[t]; });
    write(localStorage, SESSIONS_KEY, sessions);
  }
  // returns { user, loginAt } or null when nobody is logged in
  function currentSession() {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    const session = read(localStorage, SESSIONS_KEY, {})[token];
    if (!session) return null;
    const user = allUsers().find((u) => u.id === session.userId);
    return user ? { user, loginAt: session.loginAt } : null;
  }
  function logout() {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (token) {
      const sessions = read(localStorage, SESSIONS_KEY, {});
      delete sessions[token];
      write(localStorage, SESSIONS_KEY, sessions);
    }
    sessionStorage.removeItem(TOKEN_KEY);
  }

  // ---------- one-time message for the next page ----------
  function setFlash(type, message) {
    sessionStorage.setItem(FLASH_KEY, JSON.stringify({ type, message }));
  }
  function takeFlash() {
    const flash = read(sessionStorage, FLASH_KEY, null);
    sessionStorage.removeItem(FLASH_KEY);
    return flash;
  }

  return {
    MAX_ATTEMPTS, LOCK_SECONDS, MIN_PASSWORD,
    cryptoReady, register, login, logout, resetPassword, changePassword,
    findByEmail, lockSecondsLeft, currentSession, setFlash, takeFlash, passwordProblem
  };
})();
