import { resolveMx } from 'node:dns/promises';
import { createTransport } from 'nodemailer';
import type { Config, EmailAccount } from './config.ts';

export interface Mailer {
  /** False when no mailbox is set up, so passwords are printed in the terminal instead. */
  sendsEmail: boolean;
  sendPassword(to: string, password: string): Promise<void>;
}

const OUTLOOK = 'smtp.office365.com';
const GMAIL = 'smtp.gmail.com';

/** Picks the outgoing server from the servers that receive the domain's mail. Null when neither company runs it. */
export function serverFor(mxHosts: string[]) {
  if (mxHosts.some((host) => /(\.protection\.outlook\.com|\.mx\.microsoft)\.?$/i.test(host))) return OUTLOOK;
  if (mxHosts.some((host) => /\.(google|googlemail)\.com\.?$/i.test(host))) return GMAIL;
  return null;
}

async function findServer({ user, host }: EmailAccount) {
  if (host) return host;
  const domain = user.split('@')[1] ?? '';
  const records = await resolveMx(domain).catch(() => []);
  const found = serverFor(records.map((record) => record.exchange));
  if (!found) throw new Error(`Couldn't tell which mail service runs ${domain}. Add EMAIL_HOST=${OUTLOOK} for Outlook or EMAIL_HOST=${GMAIL} for Gmail.`);
  return found;
}

/** What to change when the mail service refuses the login. The reply is what the service answered. */
export function explainRefusal(host: string, { password }: EmailAccount, reply: string): string[] {
  if (host === GMAIL) {
    return [
      ...(password.length === 16 ? [] : [`EMAIL_PASSWORD has ${password.length} characters, but Google app passwords have 16. This is probably the problem.`]),
      "EMAIL_PASSWORD must come from https://myaccount.google.com/apppasswords. The normal Gmail password doesn't work.",
      'EMAIL_USER must be the account that created the app password, not an alias or a group.',
      `If this mailbox is really in Outlook, add EMAIL_HOST=${OUTLOOK}.`,
    ];
  }
  if (host !== OUTLOOK) return ['Check EMAIL_USER, EMAIL_PASSWORD and EMAIL_HOST.'];
  if (/SmtpClientAuthentication is disabled/i.test(reply)) {
    return [
      'Sending from apps ("Authenticated SMTP") is turned off for this mailbox or the whole company. Your Microsoft 365 admin can turn it on:',
      'admin.microsoft.com > Users > Active users > choose the mailbox > Mail > Manage email apps > tick Authenticated SMTP > Save changes.',
      'It can take a while to start working.',
    ];
  }
  if (/security defaults/i.test(reply)) {
    return ['Your company uses Microsoft\'s "security defaults", which block apps from sending with a password. Only your Microsoft 365 admin can change that.'];
  }
  if (/basic authentication/i.test(reply)) {
    return [
      'Microsoft has turned off password sign-in for apps in your company.',
      'Until March 31, 2027 a Microsoft 365 admin can exempt this mailbox at https://aka.ms/SMTPBasicAuthDiag. Otherwise use a Gmail account.',
    ];
  }
  return [
    'EMAIL_USER must be the full address of the mailbox itself, not an alias or a shared mailbox.',
    "EMAIL_PASSWORD is the mailbox's Outlook password. If it asks for a code when signing in, create an app password at https://mysignins.microsoft.com/security-info and use that.",
    'If the password has a # or spaces in it, put it in double quotes in .env. Write any $ in it as \\$.',
    'If both are right, ask your Microsoft 365 admin to turn on Authenticated SMTP for the mailbox, and to check that no policy blocks it.',
  ];
}

/** The mail service refused the account itself, so trying again won't help until the settings change. */
export class MailLoginError extends Error {
  constructor(host: string, account: EmailAccount, reply: string) {
    const service = host === OUTLOOK ? 'Microsoft' : host === GMAIL ? 'Google' : host;
    super(`${service} rejected the login for ${account.user}.\n${explainRefusal(host, account, reply).map((hint) => `  - ${hint}`).join('\n')}\n  Its answer: ${reply}`);
  }
}

/** Sends from an Outlook or Gmail mailbox. On your own computer it also works without, by printing the password in the terminal. */
export function createMailer({ email: account, siteUrl }: Config): Mailer {
  if (!account) {
    return {
      sendsEmail: false,
      sendPassword: async (to, password) => console.log(`\n  Email isn't set up, so nothing was sent.\n  Password for ${to}: ${password}\n`),
    };
  }
  return {
    sendsEmail: true,
    async sendPassword(to, password) {
      const next = siteUrl ? `Sign in at ${siteUrl}` : 'Go back to the Secret Santa page and enter it there.';
      const host = await findServer(account);
      const transport = createTransport({
        host,
        port: 587,
        // Starts plain and must switch to encryption before the password is sent.
        requireTLS: true,
        auth: { user: account.user, pass: account.password },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      });
      const message = {
        from: { name: 'Secret Santa', address: account.user },
        to,
        subject: 'Your Secret Santa password',
        text: `Ho ho ho!\n\nYour Secret Santa password is:\n\n${password}\n\n${next}\n\nKeep this email. You'll use the same password every time you sign in.\nIf you didn't ask for it, you can ignore this message.`,
        html: `<div style="background:#fbf5e9;padding:32px 16px;font-family:Arial,sans-serif;color:#17372b">
  <div style="max-width:440px;margin:auto;background:#fffdf9;border-radius:18px;overflow:hidden">
    <div style="background:#b3202c;color:#fbf5e9;padding:22px 28px;font:24px Georgia,serif">Ho ho ho!</div>
    <div style="padding:24px 28px;font-size:16px;line-height:1.5">
      <p style="margin:0 0 12px">Your Secret Santa password is:</p>
      <p style="margin:0 0 18px;padding:14px;background:#fbf5e9;border:2px dashed #d9a94e;border-radius:12px;text-align:center;font:bold 22px monospace;letter-spacing:1px">${password}</p>
      <p style="margin:0 0 18px">${siteUrl ? `<a href="${siteUrl}" style="color:#b3202c;font-weight:bold">Sign in to Secret Santa</a>` : next}</p>
      <p style="margin:0;color:#5d6f64;font-size:14px">Keep this email. You'll use the same password every time you sign in. If you didn't ask for it, you can ignore this message.</p>
    </div>
  </div>
</div>`,
      };
      await transport.sendMail(message).catch((error: Error & { code?: string }) => {
        throw error.code === 'EAUTH' || /basic authentication/i.test(error.message) ? new MailLoginError(host, account, error.message) : error;
      });
    },
  };
}
