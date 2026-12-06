import { render } from '@react-email/render';
import PasswordResetEmail from '../../emails/PasswordResetEmail';
import { baseUrl, emailAssetOrigin } from '@/lib/baseUrl';
import { ApiResponse } from '@/types/ApiResponse';

export async function sendPasswordResetEmail(
  email: string,
  username: string,
  token: string
): Promise<ApiResponse> {
  const origin = baseUrl();
  if (!origin) {
    // Refusing beats sending a link to the wrong host: the token is single-use and
    // expires in an hour, so a dead URL costs the user their one attempt.
    console.error('No origin available (set NEXTAUTH_URL); cannot build a reset link.');
    return { success: false, message: 'Could not send the reset email.' };
  }

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY ?? '',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Anonify', email: process.env.BREVO_SENDER_EMAIL },
        to: [{ email }],
        subject: 'Anonify — Reset your password',
        htmlContent: render(
          PasswordResetEmail({
            username,
            resetUrl: `${origin}/reset-password/${encodeURIComponent(token)}`,
            baseUrl: emailAssetOrigin(),
          })
        ),
      }),
    });

    if (!response.ok) {
      console.error('Brevo API error:', response.status, await response.text());
      return { success: false, message: 'Could not send the reset email.' };
    }

    return { success: true, message: 'Reset email sent.' };
  } catch (error) {
    console.error('Error sending password reset email:', error);
    return { success: false, message: 'Could not send the reset email.' };
  }
}
