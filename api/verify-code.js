// POST /api/verify-code   body: { email, code, token }   ->  { ok: true }
// Checks that the typed code matches the token that was made for this email.
const { normalize, checkToken, send } = require('../lib/codes');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });

  const body = req.body || {};
  const email = normalize(body.email);
  let result;
  try {
    result = checkToken(body.token, email, String(body.code || '').trim());
  } catch (error) {
    console.error('verify-code failed:', error.message);
    return send(res, 500, { error: 'The code could not be checked. Please try again later.' });
  }

  if (result.ok) return send(res, 200, { ok: true });
  const messages = {
    expired: 'This code has expired. Please ask for a new code.',
    wrong: 'The code is not correct.',
    invalid: 'This code request is not valid. Please ask for a new code.'
  };
  send(res, 400, { error: messages[result.reason] });
};
