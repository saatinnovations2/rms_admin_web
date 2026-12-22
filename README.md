# RMS Admin (React)

Web admin panel for the restaurant management system. Replaces the Flutter `rms_sys_admin` app.
Built with Vite, React 19, TypeScript, Tailwind CSS 4, TanStack Query and Recharts.

## Screens
- **Login**: admin accounts only (`/users/login`)
- **Dashboard**: today's revenue, bills, discount and tax; 7-day sales chart; best sellers; edit organization details
- **Products**: list, search, add/edit, activate/deactivate, delete, import from Excel
- **Users**: list, add, edit, deactivate/reactivate
- **Bills**: list, search, bill detail, print, void with reason
- **End of day**: day-closing reports from each terminal
- **Sales reports**: any date range; revenue, orders, average bill, guests, daily sales chart,
  order types, payment modes, best-selling items and groups; CSV export
- **Customers**: list, add/edit, activate/deactivate, delete, loyalty points
- **Branches**: add/edit (name, code, address), activate/deactivate, delete
- **Tables**: grouped by branch, add/edit seats, activate/deactivate, delete
- **Email recipients**: who receives report emails; add/edit, turn on/off
- **Orders**: every POS order (open, billed, cancelled) with items, KOT/BOT tickets and voided items
- **Kitchen performance**: items sent, average prep time, % on time, slowest dishes, latest tickets
- **Subscription banner** on the dashboard (amber in the last 14 days, red when expired)

Branding: Restro Park logo (`public/logo.png`) and orange-red theme (colours in `src/index.css`).

## Platform console (Restro Park staff)
A separate area at **/platform** with its own login (the `employee` table, not restaurant users):
- **Overview**: restaurants by status, monthly plan value, who needs attention
- **Restaurants**: search/filter; **Register restaurant** creates the restaurant, starts its plan and creates
  the owner's admin login in one step, then shows the login details to share
- **Restaurant page**: edit details, renew / extend / change plan, suspend or reactivate,
  usage against plan limits, add logins, reset passwords, deactivate logins, subscription history
- **Plans**: price, length, limits (branches, staff logins, bills per month; empty = unlimited)
- **My account**: change your own password

Restaurant admins and platform staff are signed in separately; one browser can hold both.

## Setup
```bash
npm install

cp .env.example .env.local     # then set VITE_API_BASE_URL
npm run dev                    # http://localhost:5173
```

## Configuration
| Variable | Example | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `https://api.yourdomain.com/v1/api` | Backend API base URL (baked in at build time) |

The backend must allow this site's address: set `CORS_ALLOWED_ORIGINS=https://admin.yourdomain.com` on the server.

## Build and deploy
```bash
VITE_API_BASE_URL=https://api.yourdomain.com/v1/api npm run build
```
Upload the `dist/` folder to any static host. Because it uses page URLs like `/bills/42`,
the host must send `index.html` for unknown paths, e.g. for Nginx:

```nginx
location / {
    try_files $uri /index.html;
}
```

## Notes
- Login sessions expire (7 days by default on the backend). Any request that comes back
  401 signs the user out and shows "Your session expired".
- Bill dates come from the server in UTC and are shown in the browser's local time.
