import { env } from '../config/env.js';

export async function sendAdminPasswordResetEmail(to, resetUrl) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL || !env.ADMIN_RESET_URL) throw new Error('Administrator password recovery email is not configured');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.RESEND_FROM_EMAIL, to: [to], subject: 'Reset your MaboxFrench administrator password', text: `Use this single-use link to reset your password. It expires in 15 minutes.\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.` })
  });
  if (!response.ok) {
    console.error('Resend request failed', { status: response.status });
    throw new Error('Password recovery email could not be sent');
  }
}
