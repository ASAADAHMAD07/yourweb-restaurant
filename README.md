# YourWeb restaurant QR ordering system

Saffron & Ember is a fictional Mumbai restaurant used to demonstrate the system. Run a separate instance and database for each restaurant. A single restaurant gets its own customer menu, kitchen display, owner dashboard, and table QR codes.

| Screen | Address | What you can do |
| --- | --- | --- |
| Guest menu | `/` or the URL encoded on a table QR | Search dishes, choose quantities, add a kitchen note, and place a dine-in order |
| Customer tracker | Opened after ordering | Follow Received → Preparing → Ready to serve → Served, or see a cancellation |
| Kitchen | `/staff` | Work the live queue, see table names and notes, move tickets, and review closed orders |
| Owner | `/admin` | Manage dishes, categories, prices, availability, tables and venue details, and see recent orders |
| Table QR | Owner dashboard → Table QRs | Open, download as SVG, or print a QR for each table |

The kitchen and tracker refresh every three seconds while visible. Guest menu changes refresh every seven seconds. Prices are stored in paise and the server calculates order totals. The dashboard counts today's orders in India Standard Time. Its served order value reflects tickets marked Served.

Guests pay at the restaurant. The app covers dine-in ordering. Quote payment gateways, POS and tax-invoice integration, delivery, and multi-outlet management as separate features if a client requests them.

## Run the demo on Windows

1. Install **Node.js 24 LTS** and open the extracted project folder in VS Code.
2. Open the terminal and run

   ```powershell
   node -v
   npm run demo
   ```

   If PowerShell blocks the npm script wrapper, use `npm.cmd run demo`. The app has no npm dependencies to install.
3. Open [the guest menu](http://localhost:3000/). The demo starts on Table 07 with four dishes. Open [the kitchen](http://localhost:3000/staff) in a second tab and click **Use demo password**.
4. Send an order with a note from the guest tab. In the kitchen, click **Start preparing**, **Mark ready**, and **Mark served**. Return to the guest tab to see the tracker.
5. Use [the owner dashboard](http://localhost:3000/admin) to change an item's availability or open **Table QRs**. The demo passwords are `SaffronOwner24!` for the owner and `EmberKitchen24!` for staff.
6. Use `Ctrl+C` in the terminal to stop the app. Demo records persist in `data/demo.sqlite`. Use `npm test` to run the integration checks.

### Try a QR on your phone

Connect both devices to the same local Wi-Fi. Use `ipconfig` to find your PC's IPv4 address. Open the app **using that IPv4 address** on your PC, such as `http://192.168.1.20:3000/admin`. Generate a QR from that address and scan it with the phone camera. Allow Node through the Windows firewall for the private network if needed. For a real restaurant, generate and print all table QRs after the final HTTPS domain is working.

## Run a clean client instance locally

1. Run `Copy-Item .env.example .env` in PowerShell, or `cp .env.example .env` on macOS/Linux.
2. Edit `.env`. Set different, unique owner and staff passwords of at least 14 characters. Generate a session secret with the command below and paste its result into `SESSION_SECRET`. Keep the edited `.env` out of Git and set those values on the hosting service.
3. Run `npm start` and open [the owner dashboard](http://localhost:3000/admin). The clean instance starts with an empty menu, no tables, and ordering paused.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## Deploy a client instance on Render

1. Upload the **entire extracted project folder** to the root of a private GitHub repository. Include `public/`, `server/`, `drizzle/`, `vendor/`, and `package.json`. Keep the edited `.env` and local databases on your own machine.
2. In Render, create a **Web Service**, connect that repository, and use the **Node** runtime. Select a paid service instance that supports a persistent disk. Attach the disk and set its mount path to `/var/data`.
3. Use the following settings.

   | Render setting | Value |
   | --- | --- |
   | Root Directory | Leave blank when the source is at the repo root |
   | Build Command | `node --check server/node.mjs` |
   | Start Command | `npm start` |
   | Instance count | 1 |
   | Health Check Path | `/api/menu` |
   | `NODE_VERSION` | `24.22.1` |
   | `DATABASE_PATH` | `/var/data/restaurant.sqlite` |
   | `TRUST_PROXY` | `1` |
   | `OWNER_PASSWORD` | Unique owner password |
   | `STAFF_PASSWORD` | Different unique staff password |
   | `SESSION_SECRET` | Output of the random secret command |

4. Deploy and open the HTTPS URL Render provides. Add the restaurant's custom domain in Render if the client already has one. Use that final domain to generate table QRs. Keeping the domain and database means existing QR links survive redeploys.
5. Open `/admin` and sign in. In **Restaurant settings** add the name, location, headline and welcome message. Add the venue's real menu, prices, and tables. Dish photos can use direct public HTTPS image URLs. To change the banner and icon, replace `public/assets/hero.webp` and `public/assets/flame.svg` before pushing the source.
6. Click **Open ordering**. Print one QR first. Scan it on a phone and verify the displayed table and prices. Place an order, move it through each kitchen status on a separate device, and check the guest tracker. Mark a dish sold out and verify the guest menu refreshes. Confirm the menu and tickets survive a redeploy before putting all table cards out.

Render instructions for [Web Services](https://render.com/docs/web-services), [persistent disks](https://render.com/docs/disks), and [environment variables](https://render.com/docs/configure-environment-variables).

## Client handover

- Give the owner and kitchen their own URLs and share each password with the relevant team privately. Change the app's session secret if all signed-in sessions need to be cleared.
- Confirm the final menu, dietary information, table labels and prices with the owner. Use accurate client photography and keep sample imagery for demos.
- Agree who updates the menu, who pays for the domain and hosting, and who maintains the app. Confirm how bills are collected at the counter or table.
- Agree a backup schedule. Create consistent database backups with the SQLite backup API rather than copying a live WAL database file. From the service root, run the command below and keep a separate secure copy of the resulting backup off the service disk.

  ```bash
  node --input-type=module -e "import {DatabaseSync,backup} from 'node:sqlite';const db=new DatabaseSync(process.env.DATABASE_PATH);await backup(db,'/var/data/restaurant-backup-'+Date.now()+'.sqlite');db.close()"
  ```

- A printed QR identifies a table. Anyone who has that table link can use it while the table is active. Deactivate an affected table in the dashboard if needed.
- Close web ordering from the owner dashboard when the kitchen is offline or the venue is closed. The kitchen can still work existing tickets.

## Project layout

- `public/` serves the responsive guest, kitchen and owner screens.
- `server/api.mjs` holds the common HTTP API and order rules.
- `server/node.mjs` runs the self-hosted app using SQLite on disk.
- `drizzle/0000_restaurant.sql` contains the database schema.
- `test/restaurant.test.mjs` checks the order workflow, menu changes, access roles and persistence.
