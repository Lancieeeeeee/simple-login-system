# Simple Secure Login System (HTML, CSS, JavaScript)

A small login and account system. The pages run in the browser (no framework). Only the "Forgot password" code email needs a small server function (Node.js).
It is a learning project, built in the same spirit as the login of the Document Tracking System (3 wrong tries, lock, change password, forgot password).

## Files

| File | What it does |
|---|---|
| index.html | Login page |
| register.html | Create account page |
| forgot-password.html | Password recovery page (2 steps) |
| dashboard.html | Dashboard after login (profile, status indicator, change password, logout) |
| style.css | All the styling (responsive, green for success, red for errors) |
| script.js | What each page does: buttons, forms, messages, countdown |
| auth.js | The real logic: hashing, accounts, failed attempts, lock, sessions |
| api/send-code.js | Server function: makes a 6-digit code and emails it by Gmail |
| api/verify-code.js | Server function: checks the code that the user typed |
| lib/codes.js, lib/mailer.js | Helpers for the two functions (code, signed token, Gmail sending) |
| dev-server.js | Runs everything on your computer with `npm start` |
| package.json | Lists the one package needed (nodemailer) and the start command |
| .env.example | Example of the secret settings (copy it to `.env`, never upload `.env`) |

## How to run

**On your computer (all features, recommended).** Needs Node.js (the same one you use for DTS).
1. Open the project folder in a terminal.
2. Type `npm install` (only the first time).
3. Type `npm start`, then open http://localhost:3000.

Without Gmail settings the system runs in **test mode**: the 6-digit code is printed in the terminal window instead of being emailed. Use this to try everything first. To send real emails, follow "Setting up the Gmail email" below.

**Only the login pages (no email code).** Double-click `index.html`, or use VS Code Live Server. Login, accounts, lock, dashboard and change password work. The Forgot Password page will say that the email service is not available, because it needs the server functions.

**Online.** Deploy to Vercel from GitHub, the same as the DTS (see "Deploying to Vercel").

Password hashing uses the Web Crypto API. The browser only allows it on `http://localhost`, `https://` addresses and files opened directly.

To start again from zero: open the browser tools (F12) > Application > Local Storage > delete the keys that start with `sl_`.

## Setting up the Gmail email

1. Use a Gmail account for sending (a new one just for this project is best). Turn on **2-Step Verification** in the Google account (myaccount.google.com > Security).
2. Open myaccount.google.com/apppasswords, type a name such as `login-demo`, and click Create. Google shows a 16-letter **app password**. Copy it. It is shown only once, and it is not your normal Gmail password.
3. On your computer: copy `.env.example` to a new file named `.env` and fill in:
   - `GMAIL_USER` = the Gmail address
   - `GMAIL_APP_PASSWORD` = the 16 letters (no spaces)
   - `CODE_SECRET` = any long random text (at least 16 characters). Keep it private.
4. Stop the server (Ctrl + C) and run `npm start` again. The terminal now says "Emails will be sent from ...".

Never share the app password and never upload `.env` to GitHub (`.gitignore` already blocks it).

## Deploying to Vercel

1. Upload all files and the `api` and `lib` folders to the GitHub repository (the `.env` file must NOT be uploaded).
2. In Vercel open the project > Settings > Environment Variables and add `GMAIL_USER`, `GMAIL_APP_PASSWORD` and `CODE_SECRET` (the same three names).
3. Open Deployments and redeploy the latest one so the new settings are used.
4. Online, there is no test mode. If a setting is missing, the user sees "We could not send the email" and the reason is written in the Vercel logs.

## How the 3-attempt security works

1. Every wrong password adds 1 to a counter. The screen says, for example: "Incorrect username or password. You have 2 attempts remaining."
2. On the 3rd wrong password the account is locked for 30 seconds. The screen says: "Your account has been locked due to too many failed login attempts." and shows a countdown ("Try again in 29 seconds."). The Log in button is disabled.
3. While locked, even the correct password is refused. The lock is saved in the browser, so refreshing the page does not remove it. Logging in with the email instead of the username is locked too, because the counter belongs to the account.
4. When the 30 seconds end, the button works again and you get 3 fresh tries.
5. A successful login sets the counter back to zero.
6. A name that does not exist gets the same messages and the same counter, so nobody can find out which usernames exist by trying.

## How each part works

**Create account.** The page checks that all fields are filled, the username has 3 to 20 letters, numbers or underscores, the email looks valid, the password has at least 8 characters, and both passwords match. It then checks that the username and email are not used yet (upper and lower case do not matter). The password is never saved as text: a new random salt is made for it and PBKDF2 (SHA-256, 150,000 rounds) turns it into a hash. Only the salt and the hash are saved. After success a green message appears and the browser goes to the login page.

**Login.** You can type the username or the email. The typed password is hashed with the salt of that account and compared with the saved hash. If they match, a random login token is created, saved for this browser tab, and the dashboard opens.

**Forgot password.** Step 1: type the registered email. The page checks that it exists, then the server makes a random 6-digit code and sends it by Gmail. The code is valid for 10 minutes, and a new code can be asked after 60 seconds. Step 2: type the code. The server checks it. Step 3: choose and confirm a new password (at least 8 characters). A new password also removes any lock on that account and logs the account out of other sessions.
How the server remembers the code without a database: it gives the browser a signed token (the email, the time limit and a fingerprint of the code, signed with `CODE_SECRET`). The code itself is never sent to the browser. When the user types the code, the server checks it against the token.

**Change password.** On the dashboard: type the current password (it is checked first), the new password (at least 8 characters, different from the current one) and the confirmation. A green notification appears after success.

**Login status.** The dashboard shows a green indicator "You are currently logged in.", the user's name, the login date and time, the profile and a Logout button. Logout shows "You have successfully logged out." on the login page. Opening `dashboard.html` without a login sends you back to the login page.

## Important security notes

- The accounts and passwords are saved in `localStorage` and `sessionStorage`. Anybody who can open the browser tools can read, edit or delete it. **This is NOT suitable for real production security.**
- The dashboard guard is JavaScript running in the browser. A person who knows how can bypass any browser-only check, and the lock too (by deleting `sl_attempts`). A real system must check on the **server** for every request.
- For a real system use: server-side authentication, passwords hashed with **Argon2id or bcrypt**, account lockouts enforced by the server, secure sessions (HttpOnly, Secure cookies), HTTPS, and email verification for sign-up and for password reset.
- The email code proves that the person can read that email, but the account is still in the browser. Someone who edits the browser storage can still change it. A real system keeps accounts and codes in a server database.
- The server cannot count wrong codes (it has no database), so a 6-digit code could be guessed by sending many requests. A real system limits the tries per code and per IP address. The 60-second wait between emails is also only kept in memory, per server instance.
- Anyone can call `/api/send-code` with any email address, so the demo could be used to send many emails from your Gmail. Do not use a Gmail account you care about, and delete the project or the app password when you finish.
- Passwords are never saved as plain text here. They are hashed with PBKDF2 and a unique salt for each password.

## Test scenarios

Tick each one by hand. "Expected" is what you should see.

| No | Do this | Expected |
|---|---|---|
| 1 | Create account with an empty form | "Full name is required." |
| 2 | Username `ab` | Message about 3 to 20 letters, numbers or underscores |
| 3 | Email `abc` | "Please type a valid email address." |
| 4 | Password `short` | "Password must be at least 8 characters." |
| 5 | Different Password and Confirm Password | "Passwords do not match." |
| 6 | Create account with correct data | Green "Account created successfully!", then the login page |
| 7 | Create the same username or email again | "That username is already taken." or "That email address is already registered." |
| 8 | Look at `sl_users` in Local Storage | Only `salt` and `hash`, no password text |
| 9 | Click Show / Hide beside the password | The password becomes visible, then hidden |
| 10 | Log in with a wrong password | "You have 2 attempts remaining." |
| 11 | Wrong password again | "You have 1 attempt remaining." |
| 12 | Wrong password a third time | Red lock warning, countdown from 30, button disabled |
| 13 | Refresh the page and type the username | The countdown continues |
| 14 | Wait until the countdown ends | Button works again, 3 fresh tries |
| 15 | Wrong password twice, then the correct one | Dashboard opens |
| 16 | Log out, then wrong password once | "2 attempts remaining" (the counter was reset) |
| 17 | Open `dashboard.html` after logout | You are sent to the login page |
| 18 | Log in correctly | Green "You are currently logged in.", name, date and time |
| 19 | Change password with a wrong current password | "Current password is incorrect." |
| 20 | New password shorter than 8, or not matching the confirmation | Error under the field |
| 21 | Change password with correct data | Green "Password changed successfully!" |
| 22 | Log out | "You have successfully logged out." |
| 23 | Log in with the old password, then the new one | Old fails, new works |
| 24 | Forgot Password with an unknown email | "We could not find that email address." |
| 25 | Forgot Password with the registered email | Green message "We sent a 6-digit code to j***@...", and an email with the code arrives (check Spam too; in test mode the code is in the terminal) |
| 25a | Type a wrong code | "The code is not correct." and you stay on step 2 |
| 25b | Type the correct code | Step 3 opens |
| 25c | Choose a new password, then log in with it | Green success, login page, the new password works and the old one does not |
| 25d | Click Resend code | The button counts 60 seconds, and a new code arrives. The old code no longer works |
| 25e | Wait more than 10 minutes, then type the code | "This code has expired. Please ask for a new code." |
| 26 | Make the page narrow (phone size) | No sideways scrolling, buttons stay usable |

## What was tested

97 automatic checks were run in a Chromium browser (Playwright) against these exact files (85 on the pages and the server, 12 on the email part). They cover scenarios 1 to 25e, the phone-size check of scenario 26 (no sideways scroll), a fake login token, the back button after logout, a locked account typed by email, files that the local server must not show, and JavaScript errors. All passed.

The email part was tested with a **fake nodemailer** that records what would be sent: it checks the Gmail settings used, the receiver, that the code in the email is the code that the server accepts, that the code is not in the answer to the browser, the safe message when sending fails, the time limit and the 60-second wait.

**Not tested:** sending a real email through Gmail (the tests had no Gmail account), the Vercel deployment of the `api` functions, Firefox, Safari, a real phone, and screen readers. Test the real email once with your own Gmail before you rely on it.
