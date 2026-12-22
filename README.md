# Secret Santa

An anonymous gift marketplace for the office. People add two wishes, claim a colleague's gift and mark it as bought. Only the admin can see who is behind each one.

Built with Next.js and Postgres. You need [Node.js](https://nodejs.org) 22.18 or newer.

## Run it on your computer

```sh
npm install
npm run dev
```

Open the address it prints, usually http://localhost:3000, and type a company email. There is nothing else to install: the app uses a built-in database in `.data/`, and prints new passwords in the terminal until you set up a mailbox.

To look around with sample people and gifts instead, run `npm run demo`.

### Admin and email settings

Copy the example file, fill it in and restart the app:

```sh
cp -n .env.example .env
```

| Setting | What to put there |
| --- | --- |
| `ADMIN_ID` | The name the admin signs in with |
| `ADMIN_PASSWORD` | At least 8 letters and numbers |
| `EMAIL_USER` | The Outlook or Gmail address that sends passwords |
| `EMAIL_PASSWORD` | See below |
| `EMAIL_HOST` | Optional. `smtp.office365.com` or `smtp.gmail.com`, if the app can't tell which one it is |

**Outlook (Microsoft 365).** Use the mailbox password, or an app password if signing in asks for a code. An admin must turn on sending from apps: admin.microsoft.com > Users > Active users > the mailbox > Mail > Manage email apps > Authenticated SMTP. Microsoft starts switching this kind of sign-in off [from late January 2027](https://techcommunity.microsoft.com/blog/exchange/reminder-smtp-auth-basic-authentication-will-be-disabled-by-default-soon/4583078). An admin can exempt a mailbox until March 31, 2027.

**Gmail.** Use an [app password](https://myaccount.google.com/apppasswords), not the normal one. It needs 2-Step Verification, and a Google Workspace admin may have to allow it. Changing the Google account's password cancels it.

`.env` is hidden in Finder. Press Command+Shift+Period to see it. It is never uploaded to GitHub.

The admin opens **Admin sign in** on the first page. The allowed email domains and the suggested budget are in `santa.config.ts`.

## Put it on Vercel

1. From this folder, run `npx vercel` to sign in and create the project.
2. On vercel.com, open the project's **Storage** tab, create a **Neon** Postgres database and connect it to the project. Vercel adds `DATABASE_URL` for you, and the app creates its own tables on the first visit.
3. Open **Settings > Environment Variables** and add `ADMIN_ID`, `ADMIN_PASSWORD`, `EMAIL_USER` and `EMAIL_PASSWORD`, as above.
4. Run `npx vercel --prod`.

If a step was missed, the sign-in page says which one.

## How the rules are enforced

- **Anonymity.** Participant endpoints (`server/participant.ts`) build each response field by field, without owner, claimant, buyer or dates. Gifts have random ids and are sorted by them, so order gives nothing away. Photos are re-encoded, which strips location and camera details. Tracking and affiliate tags are cut from links.
- **One claimant.** A claim is a single conditional `UPDATE` in a transaction. Postgres locks the row, so only one request can match an available gift.
- **One gift to buy each, two wishes at most, no self-claims.** Unique and `CHECK` constraints in the database (`server/schema.ts`), on top of the checks in the API.
- **Purchases are final.** Once someone confirms a purchase they can't undo it. The admin can, with Change status, if it was a mistake.
- **Every wish has a photo.** The API refuses new or edited gifts without one.
- **Sign-in.** People enter their company email. The first time, the app emails them a random password, so only the owner of the address gets in. "Forgot password" emails a new one, and the old one works until the new one is used. Passwords are stored as salted scrypt hashes, session tokens are hashed, and guesses are limited. The admin has a separate ID and password, and changing either signs the admin out everywhere. The domain and role are checked on every request.
- **Audit trail.** Every submission, claim, purchase and organiser change is stored with who and when.

## Good to know

- Redeploy (or restart) after changing `santa.config.ts` or an environment variable.
- Domain changes made in the admin's Settings page stay until you next change the same value in `santa.config.ts`.
- The admin account only runs the exchange. An admin who wants to take part joins with their own email as well.
- To run it somewhere other than Vercel, set `HOSTED=1`. It must sit behind an https proxy that sets `X-Forwarded-For`.

## Code map

`app/` routes, `screens/` and `components/` interface, `lib/` browser helpers, `server/` API and database, `shared/` types used by both, `tests/` rule and privacy tests (`npm test`).
