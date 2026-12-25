# Shinka Welfare Society

Website for the Shinka Welfare Society, a volunteer-run charity serving village Shinka. Built with React 18, Vite, React Router and Tailwind CSS, and deployed on Vercel.

## Run locally

```sh
nvm use          # Node 24
npm ci
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
npm run lint
npm test
```

## Staff workspace

Open **Staff login** or visit `/staff`. The public pages remain available without signing in. There is no public registration. A single administrator creates accounts and assigns work to individuals.

### Try it locally

1. Start the development server and open `http://localhost:5173/staff`. On the first visit the server prints a random temporary password for `admin` in the terminal. Change it on sign-in.
2. Choose **Add staff**, enter the name, username and service, and give the employee the temporary password privately. Use **Assign task** to specify the job and work area.
3. Use a separate browser profile or private window for the employee. Change the temporary password, start duty and start a task. Location sharing is optional. Mark the task complete and end duty when finished.
4. In **Field map**, select a name or pin to see the team, GPS accuracy and last update. Use **Fit team** after panning. Under **Staff → Manage**, an admin can change a team or name, reset a password, disable an account or re-enable it.

Development and preview use a local PGlite database in `~/.local/share/shinka-portal`. Set `SWS_DATA_DIR` to a private directory outside the project to change this. Use one local server or CLI at a time. Stop the server before running `npm run staff:init -- --reset-admin` if the local admin password is lost. Local development is for loopback access and synthetic data only.

### Deploy on Vercel

1. Create a private PostgreSQL database with a TLS connection and a dedicated owner for the staff tables. Configure `DATABASE_URL` and a random `CRON_SECRET` in the production environment. Do not use a `VITE_` prefix. Keep production secrets and data out of preview environments. Use a pooled connection string with certificate verification.
   - Remote connections always use TLS with certificate verification, whatever the link's `sslmode` says. Neon works as is.
   - **Supabase:** in the dashboard choose **Connect → Transaction pooler** (port 6543). The direct `db.<project>.supabase.co:5432` address is IPv6-only on the free plan and Vercel cannot reach it. Supabase signs its certificate with its own authority, so download it from **Database settings → SSL configuration** and set its full text as `DATABASE_CA` in Vercel and in the terminal used for `staff:init` (`export DATABASE_CA="$(cat prod-ca-2021.crt)"`). URL-encode special characters in the password (for example `@` as `%40`).
   - For a throwaway trial only, `DATABASE_SSL=no-verify` skips the certificate check. The connection stays encrypted but can be intercepted, so remove it before real staff data goes in. A database on the same server as the app (`localhost`) needs no TLS at all.
2. In a trusted local terminal, load the production `DATABASE_URL` into the environment and run `npm run staff:init -- --remote`. This creates the schema and prints a temporary admin password once. Re-running initialization preserves accounts and adds any new tables, so run it again after updating to a version with new tables. Do not run it in public build logs. For admin recovery use `npm run staff:init -- --remote --reset-admin` and immediately replace the temporary password.
3. Deploy the repository with Node 24 and the Vite preset. The server endpoints in `api/` and the rewrites and scheduled cleanup in `vercel.json` must deploy alongside the frontend. Uploading only `dist` leaves the API unavailable. Local accounts are separate from production.
4. On the HTTPS domain, change the admin password and test two separate accounts, GPS permissions, screen lock, logout, map updates and cleanup. Verify the [daily cleanup job](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs) returns HTTP 204. Review database backup retention and limit access to the database and admin account before adding staff.
5. Open `/staff` on each phone. Choose **Install app** in Chrome on Android or **Share → Add to Home Screen** in Safari on iPhone. Internet access is required for all staff operations. The service worker provides an offline message and does not cache private responses.

### Location and duty

- An employee must start duty and explicitly choose **Share my location**. The browser also needs location permission. [Browser geolocation](https://www.w3.org/TR/geolocation/) requires a secure context and visible page. When the app is hidden, the employee must restart sharing after returning.
- A fresh reading is requested about every 30 seconds. The admin dashboard polls about every 15 seconds and staff phones about every 45 seconds, which keeps a team of about ten within the Vercel Hobby plan's monthly function allowance. Accuracy varies by device. The map shows the server receipt time, and GPS alone cannot verify that work took place. The admin browser requests street map tiles covering the viewed area from [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/). It draws employee names and coordinates locally.
- Only the latest point is stored per employee. Stopping sharing, ending duty, signing out, a new sign-in or a password reset removes the pin on the server. A disconnected device may fail to send its stop request. A pin expires after 90 seconds without updates. Expired rows are deleted on subsequent authenticated activity or the daily production cleanup. Database backups may retain prior data.
- Duty can continue without GPS. Duty ends after 12 hours at most. Sessions last up to 16 hours with one signed-in device per account. Sign-out stops GPS but leaves duty open. Use **End duty** at the end of a shift.
- Duty records and tasks persist. Closed tasks appear for 30 days. Keep personal and patient details out of tasks. Explain location visibility and retention to staff and agree on a retention policy before rollout.

## Android app (background location)

A browser or installed PWA cannot read GPS while the screen is off. The **Shinka Staff** Android app (`android/`, built with Capacitor) opens `https://www.shinkawelfaresociety.com/staff` in a native shell and adds background location: after **Share my location**, readings continue with the screen off until the employee taps **Stop sharing**, ends duty or signs out. Android shows a "Shinka Staff is sharing your location" notification the whole time.

- The app loads the live site, so website and portal changes reach it without a new APK. A new APK is only needed for native changes (plugins, permissions, icons).
- In the app, readings are sent about every 30 seconds through native HTTP as a `beacon` action authenticated by the sharing lease alone, because Android throttles web view requests in the background. The server accepts a beacon only while the lease is fresh, duty is open and the account is signed in and enabled.
- Some phone brands stop background apps to save battery. If sharing stops with the screen off, set Shinka Staff's battery usage to **Unrestricted** in the phone's app settings.

### Build the APK

The build needs JDK 21 and Android SDK platform 37 with build-tools 37.0.0. The setup used here keeps them in `~/.local/share/shinka-android` (`jdk`, `sdk`, `gradle`):

```sh
npx cap sync android
cd android
export JAVA_HOME=~/.local/share/shinka-android/jdk ANDROID_HOME=~/.local/share/shinka-android/sdk GRADLE_USER_HOME=~/.local/share/shinka-android/gradle
./gradlew assembleRelease   # app/build/outputs/apk/release/app-release.apk
```

The release key is `~/.local/share/shinka-android/keystore/` (`shinka-staff.jks` and `keystore.properties`), outside the repository. **Back it up somewhere safe.** Android only installs an update over an existing app when it is signed with the same key. Without the key, every phone has to uninstall and reinstall. Raise `versionCode` in `android/app/build.gradle` for each new APK.

## Website content

The admin edits public website content under **Website** in the staff portal: contact details, monthly accounts, donation accounts, home page numbers, team, slideshow, gallery and services. No code change or redeploy is needed.

- `src/data/content.js` holds the built-in content. A section the admin has never saved shows these values, and **Restore original** returns to them. The public site works with the built-in content even before a database is configured.
- `src/data/schema.js` describes every editable field once. The editor builds its forms from it and the server validates every save with it. Links must start with `https://`, and service addresses cannot reuse a fixed page's address.
- Saved sections are stored in the `sw_site` table. Visitors load them from `/api/content`, which Vercel's CDN caches for a minute, so an edit appears within about a minute. Browsers always revalidate.
- Photos are resized and compressed in the admin's browser (usually to 50–300 KB), stored in `sw_images` and served from `/api/content?image=…` with permanent caching. Unused uploads are deleted after a day. Storage is capped at 300 photos.
- `/sitemap.xml` is generated by `api/sitemap.js` and lists the fixed pages plus every current service.
- Two admins editing the same section at once cannot overwrite each other. The second save is refused and asks to reload.

## Where things live

| Path | What it is |
| --- | --- |
| `src/data/content.js` | Built-in website content (contact, services, team, monthly accounts, donation accounts, home page) |
| `src/data/schema.js` | Editable fields and their validation, shared by the editor and the server |
| `src/data/site.js` | Bundled photos, icons, fixed details and navigation |
| `src/staff/` | Private sign-in, employee workspace and admin map |
| `api/`, `server/` | Server endpoints (staff portal, website content, sitemap), database schema, access checks, duty, tasks and location |
| `src/pages/` | One component per page. `ServicePage.jsx` renders every service from the current content |
| `src/components/` | Header, footer, hero slider, shared UI |
| `src/assets/` | Photos and team portraits |
| `public/` | Favicon, `robots.txt`, staff app icons and service worker |

## Common edits

Day-to-day content changes belong in the staff portal's **Website** tab. Code changes are only needed for:

- **A new bundled photo or icon choice**: import it in `src/data/site.js` (`ASSETS` or `ICON_COMPONENTS`) and add its name to `ASSET_KEYS` or `ICONS` in `src/data/schema.js`.
- **A new editable field or section**: add it to `SECTIONS` in `src/data/schema.js`, give it a default in `src/data/content.js` and map it for the pages in `resolve()` in `src/data/site.js`.
- **Changing the built-in content**: edit `src/data/content.js`. Sections already saved in the portal keep their saved values.
