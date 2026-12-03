// POST /api/send-code   body: { email }   ->  { ok: true, token }
// Makes a 6-digit code, emails it, and gives the browser a signed token.
const { normalize, isEmail, makeCode, makeToken, send, minutes } = require('../lib/codes');
const { sendCodeMail } = require('../lib/mailer');

const lastSent = new Map(); // email -> time of the last email (simple limit, per server instance)
const WAIT_SECONDS = Number(process.env.RESEND_SECONDS) >= 0 && process.env.RESEND_SECONDS !== undefined ? Number(process.env.RESEND_SECONDS) : 60;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });

  const email = normalize(req.body && req.body.email);
  if (!isEmail(email)) return send(res, 400, { error: 'Please type a valid email address.' });

  const waited = (Date.now() - (lastSent.get(email) || 0)) / 1000;
  if (waited < WAIT_SECONDS) {
    return send(res, 429, { error: 'Please wait ' + Math.ceil(WAIT_SECONDS - waited) + ' seconds before asking for a new code.' });
  }

  try {
    const code = makeCode();
    const token = makeToken(email, code);
    await sendCodeMail(email, code, minutes());
    lastSent.set(email, Date.now());
    send(res, 200, { ok: true, token, minutes: minutes() });
  } catch (error) {
    console.error('send-code failed:', error.message);   // the reason stays in the server log only
    send(res, 500, { error: 'We could not send the email. Please try again later.' });
  }
};
