# Lappify Admin

Laptop buyback admin gateway. React (Vite) on port **5173**, Django REST on port **8000**, MySQL database **`lappify_admin_db`**.

Default login: `admin` / `admin123`. Remember me stores the JWT refresh token in `localStorage`. Leaving it unchecked stores the session in `sessionStorage`.

## 1. MySQL

Create the database (root with an empty password matches the defaults in `backend/config/settings.py`):

```sql
CREATE DATABASE lappify_admin_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

```powershell
& "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -h 127.0.0.1 -e "CREATE DATABASE IF NOT EXISTS lappify_admin_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

Override the connection with `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, and `DB_PORT` if needed. The app uses PyMySQL, so a C compiler for `mysqlclient` is not required.

If nothing is listening on port 3306, start the local MySQL 8.4 instance prepared for this project:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-mysql.ps1
```

## 2. Backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 0.0.0.0:8000
```

(Optional) Run `python manage.py seed_data` only if you want sample demo data instead of adding records dynamically.

## 3. Web Admin Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173 . The API base URL defaults to `http://127.0.0.1:8000`. Set `VITE_API_URL` to point elsewhere.

## 4. Mobile App (`lappify-mobile`)

```powershell
cd lappify-mobile
npm install
npx expo start
```

Expo Metro runs on port **8081** (web preview on http://localhost:8081 or scan the QR code in Expo Go on the same Wi-Fi). The mobile app resolves `http://<host>:8000` automatically from Expo or `http://10.0.2.2:8000` on Android emulator.

## Deploy (GitHub + Render)

1. Push this repo to [Poonghuzhali/Laptopbuyback](https://github.com/Poonghuzhali/Laptopbuyback).
2. In [Render](https://dashboard.render.com/), open **Blueprints** → **New Blueprint Spec** and select the repo. Render applies `render.yaml` (PostgreSQL API + static admin UI).
3. Wait for **lappify-api** and **lappify-web** to finish deploying (push to `main` triggers rebuilds).

**Web admin (Render):** `admin` / `admin123`

**Mobile (Expo Go)** — from `lappify-mobile`:

```powershell
copy .env.example .env
# Edit .env: set EXPO_PUBLIC_ADMIN_URL to your lappify-web URL (auto-loads API from /api-config.json)
# Or set EXPO_PUBLIC_API_URL to your lappify-api URL directly.
npm install
npx expo start
```

Demo mobile logins (after deploy): **vendor** `vendor@lappify.demo` / `demo123`, **employee** `field.demo` / `demo123`.

Production API uses PostgreSQL on Render; local development still uses MySQL as above.

### Mobile vendor sign-up (verification email)

New vendor registration sends a **6-digit code by email**.

**Render free plan:** outbound **SMTP on ports 587 and 465 is blocked**, so Gmail SMTP will fail even with correct credentials. Use **Brevo over HTTPS** instead:

1. In [Brevo](https://app.brevo.com) → **SMTP & API → API keys**, create an API key (`xkeysib-…`).
2. In **Senders & IP**, verify the email address you will send from.
3. On **Render → lappify-api → Environment**, set:
   - `BREVO_API_KEY` = your `xkeysib-…` key (paste once in Render only — never commit it to git)
   - `DEFAULT_FROM_EMAIL` = same verified sender (e.g. `Vetri Buyback <you@yourdomain.com>`)
4. Deploy the latest API code and redeploy **lappify-api**.
5. Confirm: `GET https://lappify-api.onrender.com/api/health/` should return `"otp_delivery": "brevo"` (not `smtp` or `unconfigured`).
6. Rebuild the Android APK after mobile URL fixes: `cd lappify-mobile && npx eas-cli build -p android --profile preview`.

**Local development:** add `BREVO_API_KEY` and `DEFAULT_FROM_EMAIL` to `backend/.env`, or keep Gmail SMTP and leave `BREVO_API_KEY` empty.

**Paid Render instance:** you may use Gmail SMTP on port 587 instead of Resend.

Until email works, test with the demo vendor: `vendor@lappify.demo` / `demo123`.

## What you can do

- Sign in, show or hide the password, and reset it from **Forgot password?**
- Dashboard KPIs, donut chart, and purchase trend read from MySQL. The period filter reloads the trend. The row menu can view a request, change its status, assign an employee, revise the price, or delete it. Each of those writes an activity row and refreshes the KPIs.
- Sidebar routes cover Buyback (including Admin Review approve / reject / assign), Employees, Payments, Sellers, Inventory, Reports, and Settings.
- Logout clears both token stores and returns to `/login`.
