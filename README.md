# Tasbih Counter

## Host on GitHub Pages
1. Create a repository and upload every file in this folder to its root.
2. Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
3. Open the `https://USERNAME.github.io/REPO/` address.

## Or Vercel
Import the repository at vercel.com, preset "Other", no build command, Deploy.

## Install
- Android Chrome: menu → Install app (or Add to Home screen).
- iPhone Safari: Share → Add to Home Screen.
- Desktop Chrome/Edge: install icon in the address bar.

## Sync (Supabase free tier)
1. Create a project at supabase.com.
2. SQL Editor → paste `schema.sql` → Run (once).
3. Copy the Project URL and the anon (or publishable) key. Never use the service_role/secret key.
4. In the app: Settings → paste both, press Generate code, save. On other devices paste the SAME three values.

Anyone who has your key and sync code can read and change your data, so keep the code private.
Free projects pause after a period of inactivity; restore it in the dashboard. Taps stay on the device meanwhile.

## Upgrading from version 1
Export a backup, run `migration.sql` once in Supabase, upload all files over the old ones, then close and reopen the app (twice if it still looks old) on every device.

## How the rules work
- A zikr's daily target starts counting from the first day you tap it.
- Counts above a day's target pay off the oldest missed counts first.
- A streak survives a missed day if it is recovered within 2 calendar days, or logged for that date.
- Changing a target applies to past days too.

## Good to know
- Sync runs when the app opens, comes to the foreground, reconnects, or shortly after a tap. It does not run while the app is closed.
- iPhones do not support web vibration.
- After editing any file, change `tasbih-v1` in `sw.js` so devices fetch the update.
- Export a backup regularly.
