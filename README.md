# Simple Secure Login System (HTML, CSS, JavaScript)

A small login and account system that runs only in the browser. No framework and no server.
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

## How to run

**Option 1 (easiest):** double-click `index.html`. It opens in Chrome, Edge or Firefox.

**Option 2 (recommended):** in Visual Studio Code, install the "Live Server" extension, right-click `index.html`, then choose "Open with Live Server". The address will be `http://127.0.0.1:5500`.

**Option 3:** open a terminal in the project folder and type `python -m http.server 8000` (or `npx serve`), then open `http://localhost:8000`.

Password hashing uses the Web Crypto API. The browser only allows it on `http://localhost` or `https://` addresses and on files opened directly. If you see a message about Web Crypto, use Option 2 or 3.

To start again from zero: open the browser tools (F12) > Application > Local Storage > delete the keys that start with `sl_`.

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

**Forgot password.** Step 1: type the registered email, and the page checks that it exists. Step 2: type and confirm a new password (at least 8 characters). A green message appears and you go to the login page. A new password also removes any lock on that account. A real system does not do it this way: it sends an email with a secret, time-limited link, and that needs a backend server and an email service. This demo has none, so it only checks the email in this browser.

**Change password.** On the dashboard: type the current password (it is checked first), the new password (at least 8 characters, different from the current one) and the confirmation. A green notification appears after success.

**Login status.** The dashboard shows a green indicator "You are currently logged in.", the user's name, the login date and time, the profile and a Logout button. Logout shows "You have successfully logged out." on the login page. Opening `dashboard.html` without a login sends you back to the login page.

## Important security notes

- Everything is saved in `localStorage` and `sessionStorage`. Anybody who can open the browser tools can read, edit or delete it. **This is NOT suitable for real production security.**
- The dashboard guard is JavaScript running in the browser. A person who knows how can bypass any browser-only check, and the lock too (by deleting `sl_attempts`). A real system must check on the **server** for every request.
- For a real system use: server-side authentication, passwords hashed with **Argon2id or bcrypt**, account lockouts enforced by the server, secure sessions (HttpOnly, Secure cookies), HTTPS, and email verification for sign-up and for password reset.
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
| 25 | Forgot Password with the registered email, new password | Step 2 opens, green success, then the login page |
| 26 | Make the page narrow (phone size) | No sideways scrolling, buttons stay usable |

## What was tested

65 automatic checks were run in a Chromium browser (Playwright) against these exact files. They cover scenarios 1 to 25 and the phone-size check of scenario 26 (no sideways scroll), plus a fake login token, the back button after logout, a locked account typed by email, and JavaScript errors. All passed. Not tested: Firefox, Safari, a real phone, and screen readers.
