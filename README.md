# Taher & Aya — Wedding Invitation

A cinematic wedding invitation with a private dashboard for guests, RSVPs, analytics, music, photos and all wording.

- **Guest invitation:** `https://YOUR-ADDRESS/` (general link) or `https://YOUR-ADDRESS/i/<personal-code>` (one link per guest or family)
- **Private dashboard:** `https://YOUR-ADDRESS/admin`

Guests open their link straight from WhatsApp in the phone's browser. They don't download anything, install an app or create an account.

---

## What's included

| Area | What it does |
|---|---|
| Opening screen | Burgundy satin curtains, floral corners, T & A monogram, names and date. Tapping **Open Invitation** draws the curtains back, starts the music and reveals the invitation. |
| Invitation | Save the Date, personal greeting (e.g. "Dear Sarah, a special seat has been reserved for you."), invitation message, bride & groom with families, photo gallery, reception details, live countdown in Cairo time, January 2027 calendar, Google/Apple calendar buttons, animated timeline, map with directions, RSVP and closing message. |
| RSVP | Joyfully Accepts / Regretfully Declines, number of attendees capped at the seats reserved, optional message. Guests can change their reply. Replies close after the deadline (configurable). |
| Guests | Add one by one or import from Excel/CSV. Each guest gets a private link, a seat count and a side (Aya / Taher), plus WhatsApp share buttons. You can search, filter, sort, edit, set a status manually, and export to Excel or CSV. |
| Analytics | Page views, unique links opened, repeat visits, "Open Invitation" clicks, RSVP conversion, opened-but-no-reply list, daily trends and recent activity. Refreshes every 30 seconds. |
| Content | Every text, the date/time/venue/map, timeline, colours, sections, decorations, music and photos can be edited from the dashboard. Changes are saved as a **draft**. Use **Preview** to check them, then **Publish**. Guest links never change. |
| Music | Upload an MP3/M4A, replace it, preview it, and set volume, loop and on/off. A floating play/pause button is shown. One audio player runs for the whole page, so the song never restarts while scrolling. |

Status colours in the dashboard: **green** = confirmed, **red** = declined, **amber** = opened but no reply, **grey** = not opened.

---

## Hosting: what it costs

The app is one Node.js server plus a small SQLite database file and an uploads folder. It needs a host that keeps files permanently (a "volume" or "persistent disk").

| Option | Monthly cost | Notes |
|---|---|---|
| **Railway, Hobby plan (recommended)** | **$5/month**, which includes $5 of usage. A small site like this normally stays within it. Volume storage is $0.15/GB/month, and this site needs well under 1 GB. | Easiest setup. Free `*.up.railway.app` address. |
| Render, Starter instance + disk | $7/month + $0.25/GB/month disk | Render's free tier can't attach a disk, so the data would be lost. Don't use the free tier. |
| Any VPS (Hetzner, DigitalOcean, etc.) with Docker | from about $4–6/month | Uses the included `Dockerfile`. You manage the server and the HTTPS certificate. |
| Custom domain (optional) | about $10–15/year | For example `taherandaya.com`. Not required: the free host address works in WhatsApp. |

Prices come from the providers' pricing pages as of December 2026 and may change. Check before you sign up.

---

## Deploy on Railway (step by step, about 15 minutes)

1. **Put the code on GitHub.** Create a private repository and upload the contents of this folder (everything except `node_modules` and `data`).
2. **Create the Railway project.** Go to railway.com, sign in with GitHub, and choose **New Project → Deploy from GitHub repo**. Pick your repository. Railway detects Node.js and runs `npm start`.
3. **Add a volume (important).** In the service, open **Settings → Volumes → Add volume** and set the mount path to `/data`. Your database, photos and music live here, so they survive restarts and redeploys. The app finds the volume automatically.
4. **Set variables.** Under **Variables**, add:
   - `ADMIN_PASSWORD` = a long password of your choice (used for `/admin`)
   - `PUBLIC_URL` = your public address (fill this in after step 5, for example `https://taher-aya.up.railway.app`)
5. **Get the public address.** Open **Settings → Networking → Generate Domain**. Railway gives you an address like `https://taher-aya.up.railway.app`. To use your own domain, add it in the same place and follow Railway's DNS instructions.
6. **Upgrade to Hobby ($5/month)** so the site stays awake. On the free tier, sleeping services take a few seconds to wake, and guests would notice that.
7. Open `https://YOUR-ADDRESS/admin` and sign in.

> If you forget the password, set `RESET_ADMIN_PASSWORD=1` along with a new `ADMIN_PASSWORD`, redeploy once, then remove `RESET_ADMIN_PASSWORD`.

### Other hosts
- **Docker / VPS:** `docker build -t wedding . && docker run -d -p 80:3000 -v wedding-data:/data -e ADMIN_PASSWORD=... -e PUBLIC_URL=https://... wedding`. Put it behind a reverse proxy with HTTPS, such as Caddy.
- **Render:** create a Web Service from the repo with build command `npm ci` and start command `npm start`. Add a disk mounted at `/data` and set `DATA_DIR=/data` and `ADMIN_PASSWORD`.

### Run on your computer (optional)
Requires Node.js 22.13 or newer.
```
npm install
ADMIN_PASSWORD=yourpassword npm start      # Windows PowerShell: $env:ADMIN_PASSWORD="yourpassword"; npm start
```
Then open http://localhost:3000 and http://localhost:3000/admin.

---

## First-time setup in the dashboard

1. **Photos & Music**
   - Upload your song (MP3 or M4A, up to 30 MB). Use a song you have permission to use. Set the volume and loop.
   - Upload the bride and groom portraits and your gallery photos. Photos are optimised automatically for phones.
   - Optional: upload a transparent PNG of your real bouquet to replace the built-in florals, and a picture for WhatsApp link previews.
2. **Invitation:** check every text, the RSVP deadline (currently 20 December 2026), the timeline and the venue capacity (optional, used for "seats left").
3. **Preview** (top right) → check on your phone → **Publish**.
4. **Guests**
   - **Import Excel / CSV**: download the template from the import window. Columns: `Name`, `Category` (Aya or Taher), `Seats`, `Phone`, `Notes`. Arabic headers such as الاسم and عدد are recognised too.
   - Or **+ Add guest** one at a time. The new link is copied automatically.
   - Turn off "Show the guest's name" for any guest who shouldn't see a personal greeting.
5. **Share:** in the guest list, press **WhatsApp** on a guest. WhatsApp opens with your message and their personal link filled in. Edit the message wording under **Invitation → WhatsApp message**. Egyptian numbers like `01001234567` are converted to international format automatically.

### Good to know
- **Opens are counted** only when a real browser loads the invitation. WhatsApp's own link-preview fetch is not counted, and neither are your visits while you are signed in to the dashboard. To test a guest link as a guest would, use a private/incognito window. **Reset open tracking** in the guest's edit window clears test opens.
- **An opened link doesn't prove who opened it.** A link can be forwarded. The dashboard reports what happened to each link, not to each person. No fingerprinting, IP logging per guest or other personal data is collected.
- **New link** in a guest's edit window cancels the old link, for example if it was shared by mistake.
- **Music** starts when the guest taps "Open Invitation". Phones never allow sound before a tap. The song pauses when the guest switches apps and resumes when they come back.
- **WhatsApp previews are cached by WhatsApp.** If you change the preview image after sharing links, older chats may keep the old preview for a while.
- **Backups:** use **Export Excel** regularly. For a full backup, download the `/data` volume from Railway (it holds `wedding.db` and `uploads/`).
- **Reduced motion:** guests whose phones are set to reduce motion get the invitation without curtains, petals or parallax.

---

## Security

- The dashboard is protected by a password. Passwords are hashed with scrypt, and sessions use signed, HttpOnly, SameSite=Strict cookies that expire after 14 days.
- Changing the password signs out every other session.
- Every dashboard request is checked on the server. Guest lists, replies, exports and analytics can't be reached without signing in.
- State-changing dashboard calls require a custom header, which blocks cross-site request forgery.
- Login, RSVP and tracking endpoints are rate-limited.
- Guest links use 96-bit random codes, so they can't be guessed. A guest's page only receives that guest's name, seats and reply, never phone numbers, notes or other guests' data.
- Uploads are checked by file signature, not just extension. Images are re-encoded.
- A strict Content-Security-Policy is set, and search engines are asked not to index the invitation.
- The `xlsx` package has advisories about **reading** untrusted spreadsheets. On the server it is only used to **write** exports. Spreadsheets are read only in your own browser, from files you choose.

## Tests

```
DATA_DIR=/tmp/wtest ADMIN_PASSWORD=testpass123 PORT=3100 node server.js &
BASE=http://localhost:3100 PASS=testpass123 node tests/api.test.js path/to/song.mp3 path/to/photo.jpg
```
There are 43 end-to-end checks covering security, guests, import, tracking, RSVP rules, analytics, exports, draft/publish, deadline closing, uploads and link regeneration.

## Project layout

```
server.js            API, auth, database, uploads, exports, link previews
defaults.js          Original wording, timeline, colours (used on first run)
public/index.html    Invitation page
public/assets/       invite.js / invite.css (invitation), floral.js (botanical artwork),
                     admin.js / admin.css (dashboard), og.jpg (WhatsApp preview), favicon
public/admin.html    Dashboard
tests/api.test.js    End-to-end checks
Dockerfile           For VPS / Docker hosting
```
