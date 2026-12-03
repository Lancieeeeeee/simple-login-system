/*
  lib/mailer.js - sends the code by Gmail (using an "app password").

  Settings come from environment variables (never write them in the code):
    GMAIL_USER          your Gmail address
    GMAIL_APP_PASSWORD  the 16-letter app password from your Google account

  On your own computer, if these are empty, the code is printed in the terminal
  instead, so you can test without sending a real email. This shortcut is
  turned off online (Vercel), where a missing setting is an error.
*/
async function sendCodeMail(to, code, minutes) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    if (process.env.VERCEL) throw new Error('GMAIL_USER or GMAIL_APP_PASSWORD is not set');
    console.log('[TEST MODE] No Gmail settings. The reset code for ' + to + ' is ' + code);
    return { dev: true };
  }

  const nodemailer = require('nodemailer');
  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  await transporter.sendMail({
    from: '"Simple Login System" <' + user + '>',
    to,
    subject: 'Your password reset code',
    text: 'Your password reset code is ' + code + '.\n\nIt is valid for ' + minutes + ' minutes.\nIf you did not ask for it, you can ignore this email. Nobody can change your password without this code.',
    html: '<p>Your password reset code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">' + code + '</p><p>It is valid for ' + minutes + ' minutes.</p><p>If you did not ask for it, you can ignore this email. Nobody can change your password without this code.</p>'
  });
  return { dev: false };
}

module.exports = { sendCodeMail };
