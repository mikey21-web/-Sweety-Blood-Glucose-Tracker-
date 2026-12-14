const nodemailer = require('nodemailer');

let transport = null;

function getTransport() {
  if (transport) return transport;
  if (!process.env.SMTP_HOST) return null;
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  return transport;
}

// Without SMTP the message is logged instead, so the whole notification flow
// stays usable in development and Docker demos.
async function sendEmail({ to, subject, text }) {
  const mailer = getTransport();
  if (!mailer) {
    console.log(`[email:dev] to=${to} subject="${subject}" body="${text}"`);
    return { sent: false, reason: 'SMTP is not configured - logged instead.' };
  }
  await mailer.sendMail({
    from: process.env.SMTP_FROM || 'sweety@localhost',
    to,
    subject,
    text,
  });
  return { sent: true };
}

module.exports = { sendEmail };
