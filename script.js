/*
  script.js - what happens on each page (buttons, forms, messages).
  The real login logic is in auth.js. This file only connects it to the screen.
  Each HTML page has data-page="..." on its <body>, so one file can serve all pages.
*/

// ---------- small helpers ----------
function $(id) {
  return document.getElementById(id);
}

// show a red (error) or green (success) message in the box with id="message"
function showMessage(type, text) {
  const box = $('message');
  box.textContent = text;
  box.className = 'alert ' + type;
  // restart the little shake animation for errors
  if (type === 'error') {
    void box.offsetWidth;
    box.classList.add('shake');
  }
}
function hideMessage() {
  const box = $('message');
  if (box) box.className = 'alert hidden';
}

// show or clear the red text under one field
function setFieldError(field, text) {
  const input = $(field);
  const small = $(field + '-error');
  if (small) small.textContent = text || '';
  if (input) input.classList.toggle('invalid', !!text);
}
function clearFieldErrors(form) {
  form.querySelectorAll('.error').forEach((s) => (s.textContent = ''));
  form.querySelectorAll('input').forEach((i) => i.classList.remove('invalid'));
}

// Show / Hide password buttons
function setupPasswordToggles() {
  document.querySelectorAll('.toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const input = $(button.dataset.toggle);
      const hidden = input.type === 'password';
      input.type = hidden ? 'text' : 'password';
      button.textContent = hidden ? 'Hide' : 'Show';
      button.setAttribute('aria-label', hidden ? 'Hide password' : 'Show password');
    });
  });
}

// stop everything when the browser cannot do the password hashing
function checkCrypto() {
  if (Auth.cryptoReady()) return true;
  const box = $('message');
  if (box) {
    showMessage('error', 'This browser blocks the Web Crypto API on this address. Open the project through http://localhost (for example with VS Code Live Server) or use a recent version of Chrome, Edge or Firefox.');
  }
  document.querySelectorAll('form button[type="submit"]').forEach((b) => (b.disabled = true));
  return false;
}

// ---------- LOGIN PAGE ----------
function setupLoginPage() {
  // already logged in? go straight to the dashboard
  if (Auth.currentSession()) {
    location.replace('dashboard.html');
    return;
  }

  const form = $('loginForm');
  const identifier = $('identifier');
  const password = $('password');
  const button = $('loginButton');
  let timer = null;

  // message left by another page (for example "You have successfully logged out.")
  const flash = Auth.takeFlash();
  if (flash) showMessage(flash.type, flash.message);

  // red warning with a countdown while the account is locked
  function startCountdown(seconds) {
    clearInterval(timer);
    let left = seconds;
    button.disabled = true;
    const box = $('message');

    function draw() {
      box.className = 'alert error';
      box.innerHTML = '';
      box.append('Your account has been locked due to too many failed login attempts.');
      const c = document.createElement('span');
      c.className = 'countdown';
      c.textContent = 'Try again in ' + left + ' second' + (left === 1 ? '' : 's') + '.';
      box.appendChild(c);
    }
    draw();
    timer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(timer);
        button.disabled = false;
        showMessage('success', 'The lock is over. You can try to log in again.');
      } else {
        draw();
      }
    }, 1000);
  }

  // if the typed account is still locked (for example after a page refresh), show the countdown again
  function checkExistingLock() {
    const left = Auth.lockSecondsLeft(identifier.value);
    if (left > 0) {
      startCountdown(left);
    } else if (button.disabled) {
      clearInterval(timer);
      button.disabled = false;
      hideMessage();
    }
  }
  identifier.addEventListener('input', checkExistingLock);
  identifier.addEventListener('change', checkExistingLock);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!checkCrypto()) return;
    hideMessage();
    button.disabled = true;
    button.textContent = 'Checking...';

    const result = await Auth.login(identifier.value, password.value);

    button.textContent = 'Log in';
    if (result.ok) {
      location.href = 'dashboard.html';
      return;
    }
    button.disabled = false;

    if (result.reason === 'empty') {
      showMessage('error', 'Please type your username or email and your password.');
    } else if (result.reason === 'locked') {
      password.value = '';
      startCountdown(result.secondsLeft);
    } else {
      const n = result.remaining;
      showMessage('error', 'Incorrect username or password. You have ' + n + ' attempt' + (n === 1 ? '' : 's') + ' remaining.');
      password.select();
    }
  });
}

// ---------- CREATE ACCOUNT PAGE ----------
function setupRegisterPage() {
  const form = $('registerForm');
  const button = $('registerButton');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!checkCrypto()) return;
    hideMessage();
    clearFieldErrors(form);
    button.disabled = true;

    const result = await Auth.register({
      fullName: $('fullName').value,
      username: $('username').value,
      email: $('email').value,
      password: $('password').value,
      confirm: $('confirm').value
    });

    if (!result.ok) {
      button.disabled = false;
      setFieldError(result.field, result.message);
      $(result.field).focus();
      return;
    }

    // success: show a message, then go to the login page
    form.reset();
    showMessage('success', 'Account created successfully! Taking you to the login page...');
    Auth.setFlash('success', 'Account created. You can log in now.');
    setTimeout(() => (location.href = 'index.html'), 2000);
  });
}

// ---------- FORGOT PASSWORD PAGE ----------
// Step 1: email -> the server emails a 6-digit code
// Step 2: type the code -> the server checks it
// Step 3: choose a new password
async function callApi(url, data) {
  let response;
  try {
    response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  } catch (e) {
    if (location.protocol === 'file:') {
      return { ok: false, error: 'The email service is not available when the page is opened as a file. Run npm start and open http://localhost:3000 (see README).' };
    }
    return { ok: false, error: 'Cannot reach the server. Check your internet connection.' };
  }
  let body = null;
  try { body = await response.json(); } catch (e) { /* not JSON */ }
  if (!body) {
    return { ok: false, error: 'The email service is not available here. If you opened the page as a file, run npm start and open http://localhost:3000 (see README).' };
  }
  return response.ok ? body : { ok: false, error: body.error || 'Something went wrong. Please try again.' };
}

function maskEmail(email) {
  const [name, domain] = email.split('@');
  return name.slice(0, 1) + '***@' + domain;
}

function setupForgotPage() {
  const emailForm = $('emailForm');
  const codeForm = $('codeForm');
  const resetForm = $('resetForm');
  const resend = $('resendButton');
  let email = '';        // the email that got a code
  let token = '';        // signed token from the server
  let timer = null;

  function showStep(n) {
    emailForm.classList.toggle('hidden', n !== 1);
    codeForm.classList.toggle('hidden', n !== 2);
    resetForm.classList.toggle('hidden', n !== 3);
    $('stepText').textContent = ['', 'Step 1 of 3: we will email you a code', 'Step 2 of 3: type the code from your email', 'Step 3 of 3: choose a new password'][n];
  }

  // the Resend button waits 60 seconds after each email
  function startResendWait() {
    clearInterval(timer);
    let left = 60;
    resend.disabled = true;
    resend.textContent = 'Resend code (' + left + ')';
    timer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(timer);
        resend.disabled = false;
        resend.textContent = 'Resend code';
      } else {
        resend.textContent = 'Resend code (' + left + ')';
      }
    }, 1000);
  }

  // ask the server to email a code; returns true when it was sent
  async function sendCode(button) {
    button.disabled = true;
    const result = await callApi('/api/send-code', { email });
    button.disabled = false;
    if (!result.ok) {
      showMessage('error', result.error);
      return false;
    }
    token = result.token;
    showMessage('success', 'We sent a 6-digit code to ' + maskEmail(email) + '. It is valid for ' + result.minutes + ' minutes. Check your Inbox and Spam folder.');
    startResendWait();
    return true;
  }

  // step 1
  emailForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessage();
    setFieldError('email', '');
    const typed = $('email').value.trim();
    if (!typed) return setFieldError('email', 'Please type your email address.');
    if (!Auth.findByEmail(typed)) return setFieldError('email', 'We could not find that email address.');

    email = typed.toLowerCase();
    if (await sendCode($('sendButton'))) {
      showStep(2);
      $('code').value = '';
      $('code').focus();
    }
  });

  // resend
  resend.addEventListener('click', async () => {
    hideMessage();
    setFieldError('code', '');
    await sendCode(resend);
  });

  // use another email
  $('otherEmail').addEventListener('click', () => {
    clearInterval(timer);
    token = '';
    hideMessage();
    showStep(1);
    $('email').focus();
  });

  // step 2
  codeForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessage();
    setFieldError('code', '');
    const code = $('code').value.trim();
    if (!/^\d{6}$/.test(code)) return setFieldError('code', 'The code has 6 digits.');

    $('verifyButton').disabled = true;
    const result = await callApi('/api/verify-code', { email, code, token });
    $('verifyButton').disabled = false;
    if (!result.ok) return setFieldError('code', result.error);

    clearInterval(timer);
    showMessage('success', 'Code accepted. Now choose a new password.');
    showStep(3);
    $('newPassword').focus();
  });

  // step 3
  resetForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!checkCrypto()) return;
    hideMessage();
    clearFieldErrors(resetForm);

    const problem = Auth.passwordProblem($('newPassword').value);
    if (problem) return setFieldError('newPassword', problem);
    if ($('newPassword').value !== $('confirm').value) return setFieldError('confirm', 'Passwords do not match.');

    const result = await Auth.resetPassword(email, $('newPassword').value, $('confirm').value);
    if (!result.ok) return showMessage('error', result.message);

    resetForm.classList.add('hidden');
    showMessage('success', 'Your password was changed successfully! Taking you to the login page...');
    Auth.setFlash('success', 'Password changed. You can log in with the new password.');
    setTimeout(() => (location.href = 'index.html'), 2500);
  });
}

// ---------- DASHBOARD PAGE ----------
function setupDashboardPage() {
  // The guard: if nobody is logged in, send the visitor to the login page.
  // (This is only a browser check. A real system must also check on the server.)
  function guard() {
    const session = Auth.currentSession();
    if (!session) {
      location.replace('index.html');
      return null;
    }
    return session;
  }

  const session = guard();
  if (!session) return;
  let user = session.user;

  // the page comes back from the browser history after logout? check again
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && !Auth.currentSession()) location.replace('index.html');
  });

  // fill the page
  $('welcomeName').textContent = user.fullName;
  $('pFullName').textContent = user.fullName;
  $('pUsername').textContent = user.username;
  $('pEmail').textContent = user.email;
  $('pSince').textContent = new Date(user.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  $('loginTime').textContent = 'Logged in on ' + new Date(session.loginAt).toLocaleString();
  document.body.classList.remove('guard'); // show the page

  // logout
  $('logoutButton').addEventListener('click', () => {
    Auth.logout();
    Auth.setFlash('success', 'You have successfully logged out.');
    location.href = 'index.html';
  });

  // change password
  const form = $('changeForm');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!checkCrypto()) return;
    if (!guard()) return;
    hideMessage();
    clearFieldErrors(form);

    const result = await Auth.changePassword(user, $('current').value, $('newPassword').value, $('confirm').value);
    if (!result.ok) {
      // auth.js says which field has the problem: current, new or confirm
      setFieldError(result.field === 'new' ? 'newPassword' : result.field, result.message);
      return;
    }

    form.reset();
    user = Auth.currentSession().user;
    const toast = $('toast');
    toast.textContent = 'Password changed successfully!';
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3500);
  });
}

// ---------- start ----------
document.addEventListener('DOMContentLoaded', () => {
  setupPasswordToggles();
  const page = document.body.dataset.page;
  if (page === 'login') setupLoginPage();
  if (page === 'register') setupRegisterPage();
  if (page === 'forgot') setupForgotPage();
  if (page === 'dashboard') setupDashboardPage();
});
