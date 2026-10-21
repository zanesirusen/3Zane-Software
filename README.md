# 3Zane Roblox Asset Downloader

Vercel-hosted downloader for Roblox assets that the requesting account is authorized to access. The endpoint checks metadata before downloading and streams each requested asset file separately to the selected local folder.

See [Update Notes](./UPDATE-NOTES.md) for the latest release summary.

## Deploy to Vercel

1. Import this project into Vercel and set the project root to this folder.
2. Create a Neon Postgres project and add its pooled connection string to Vercel as the `DATABASE_URL` **Secret** environment variable. The application creates its Place ID hint table and index automatically on its first download request.
3. Create a Cloudflare Turnstile widget for the site's domain.
4. Add `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` as Vercel environment variables. The site key is public; keep the secret key server-side. Also add `DASHBOARD_ACCESS_KEY` as the access key users enter and `DASHBOARD_TOKEN_SECRET` as a random secret of at least 32 bytes; keep both as Vercel Secrets. Generate the token secret with `openssl rand -hex 32`. Set `SPOOFER_API_KEY` as a long, random Vercel Secret for the existing server configuration check.
5. Deploy and open the Vercel URL.

Required Vercel environment variables:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string; rotate the Neon password if the old connection string has been shared. |
| `TURNSTILE_SITE_KEY` | Public site key from the Cloudflare Turnstile widget configured for the production domain. |
| `TURNSTILE_SECRET_KEY` | Secret key from that same Turnstile widget. |
| `SPOOFER_API_KEY` | A random server-side configuration key; generate a fresh value beginning with `3Zane_`. |
| `DASHBOARD_ACCESS_KEY` | The key users enter in the dashboard. It must exactly match the intended key. |
| `DASHBOARD_TOKEN_SECRET` | Random secret of at least 32 bytes; generate with `openssl rand -hex 32`. |

Add all six values to the Vercel Production environment (and Preview/Development only if those deployments are used), then redeploy. `TURNSTILE_SITE_KEY` is the only public value; store the other five as secrets. Vercel's built-in variables such as `VERCEL_URL` do not need to be created manually.

The dashboard requires an access key on first use. `/api/access` exchanges the key for a signed long-lived session that is stored locally by the browser or desktop app, so closing and reopening the app does not require the key again. Both metadata inspection and downloads reject requests without a valid session. Rotating `DASHBOARD_TOKEN_SECRET` revokes saved sessions and requires users to enter the access key again. The access key and token-signing secret are never included in the site bundle. Access verification is rate-limited per IP and warm function instance; Vercel function restarts reset the in-memory limiter. Save these environment values before deleting or recreating the Vercel project; deleting the Vercel project does not require deleting the separate Neon or Cloudflare projects.

The installed Windows desktop app checks GitHub Releases for updates on launch and every 30 minutes while open. Updates download automatically in the background; when ready, the app offers **Restart now** or **Later**. Restarting installs the update and reopens the app, while choosing Later installs it automatically the next time the app exits. This updater is supported by the installed NSIS setup build; the portable executable/ZIP does not update itself.

Neon stores up to ten successful Place ID hints per asset, up to 100 hints per verified asset creator/community, and a shared list of the 500 most recently successful Place IDs. The downloader tries up to 50 cached hints per asset request. Creator/community hints are looked up from Roblox asset metadata and from the discovered experience that actually worked. These are search hints, not authorization: Roblox still checks each request against the supplied cookie. File bytes and Roblox cookies are never written to Neon. Download results are held temporarily in Vercel Function memory and sent in the download response; the browser receives them through the Vercel endpoint, not a direct Roblox-to-browser upstream connection.

When cached hints and the authenticated account/group discovery do not work, the downloader also tries a bounded public-experience discovery flow compatible with the 3Zane My ID/Railway approach (up to ten game-list pages per creator). This fallback does not send the cookie to the public game-list endpoint; every candidate is still checked with Roblox using the caller's cookie, and Roblox remains the authority for access.

A cached Place ID is only a search hint, not authorization. Roblox still checks every request using the cookie supplied for that request. Use only assets your account is allowed to access. The cookie is sent to this function and Roblox but is not logged or stored by the server. In the Windows desktop app, the cookie is encrypted with Electron `safeStorage` on the device; in browser mode, it stays in memory only until the tab is closed.

`SPOOFER_API_KEY` is read only by the server as a deployment configuration check; it is not a Roblox credential and is never sent to the browser or Roblox. Dashboard sessions gate both metadata inspection and downloads. `/api/download` additionally requires a valid, one-time Cloudflare Turnstile token for the configured hostname and `asset_download` action, verified server-side with `TURNSTILE_SECRET_KEY`, before it processes the Roblox request. Downloading also requires the user's Roblox cookie, and Roblox decides which assets that account can access.

The request limit allows up to 200 requests per minute per IP and per warm function instance. It is best-effort: its counters live in function memory, reset when Vercel recycles an instance, and are not shared between separate Vercel instances. It therefore cannot guarantee a global 200-request quota across all users and instances. Turnstile protects downloads from simple automated requests, while the in-memory limit is only a secondary safeguard.

The dashboard's Live status tab shows global asset success/failure totals, success rate, and the latest 20 completed request summaries, refreshed every three seconds. The website and Windows desktop app load the same hosted dashboard and read/write the same Neon-backed global totals; activity is never partitioned by IP address or device. Neon stores only aggregate counts and generic activity timestamps; cookies, account/IP identifiers, and asset IDs are not included. A success means Roblox returned the asset to the server; it does not confirm that the user's device finished saving it. The sidebar reports API Online when the authenticated live-status endpoint and shared statistics are reachable, and switches to API Offline on request errors. The UI retries automatically without clearing the last displayed totals or activity, and refreshes immediately when the window becomes visible again. Live status requires the same dashboard access session as the rest of the app.

## Download endpoint

The web page first calls `POST /api/inspect` to retrieve actual Roblox asset name, type, and creator metadata. Before downloading, it obtains a one-time Turnstile token and sends it to `/api/download`; the visible widget stays mounted until the server response so its success state is not immediately removed. The secret used to verify that token is never sent to the browser. The file size is not exposed by the metadata endpoint, so the UI explicitly shows it as unavailable until bytes are received; the execution log then reports actual response sizes. On desktop widths, equally sized download form and execution log panels appear side-by-side; on narrow screens they stack. The execution log and metadata list have fixed maximum heights with internal scrolling, so entering several asset IDs does not make the results panel grow indefinitely. A multi-asset request returns each original asset as a separate file; the UI saves every file to the selected folder rather than creating a ZIP. Each asset is retried up to two times after its first failed attempt. If an asset still fails in a multi-asset request, it is reported in the log and the server continues processing the remaining IDs; successful files are still saved. Users can select a local download folder in supported browsers using the File System Access API. The browser asks the user to choose and grant access to the folder; the selection lasts only for the current page session. For privacy, browsers do not reveal the absolute local path to the website, so the UI shows the selected folder's name rather than inventing a full path. Without browser support or a selected folder, downloads use the browser's configured download location. The optional manual Place ID field accepts multiple IDs separated by commas and applies the hints to every asset in the request.

`POST /api/download`

```http
Authorization: Bearer <dashboard access token>
X-Roblox-Cookie: <your .ROBLOSECURITY value>
Content-Type: application/json
```

```json
{
  "assetIds": ["123456789", "987654321"],
  "placeId": "",
  "placeIdHints": [],
  "turnstileToken": "<one-time token>"
}
```

The endpoint accepts at most 1,000 distinct numeric asset IDs of up to 20 digits each and up to ten optional Place ID hints. A manual Place ID applies to every asset in the request; enter multiple Place IDs separated by commas or new lines. Duplicate asset IDs are removed automatically. The web and desktop clients can scan text files of any extension, including TXT, Lua/Luau, JSON, CSV, and XML, for numeric IDs, IDs followed by a hyphen and a name (for example, `77533933904801 - DJ Coba Coba`), named rows such as `Dozyy - Tdyy THE SYMPHONE | \`75020969108533\``, Roblox asset URLs, and recognized named asset fields. Binary files are not parsed. Lua asset fields such as `SoundId` are recognized without treating unrelated values such as playback speed or a local variable named `id` as asset IDs. Named pairs such as `{ "Gunz - Lawan Arus Speed 040", 107996315624826 }` retain the name for the downloaded filename and desktop auto-published asset name; Windows-invalid filename characters are sanitized. Roblox metadata is queried for every ID; an unavailable metadata response is explicitly shown as unconfirmed, and Roblox's response during download is the final validation. File imports add only the recognized, deduplicated IDs to the editable input; unrelated source text is not inserted into the asset-ID field. One asset is returned as a file. The web and desktop clients request multiple assets using `responseFormat: "individual"` in batches of 20; each separate file is streamed as soon as it finishes and saved by the client, so a slower asset does not hold back completed files. If a Vercel request is interrupted, the client starts a fresh request with a new Turnstile token and resumes only assets not yet saved, up to three request attempts per batch. A persistent outage or failed assets are reported for manual retry. Up to three asset downloads run concurrently to limit server memory use. Each asset gets up to three total attempts; exhausted failures are reported per ID without stopping the remaining IDs. Clients that omit this option retain the legacy ZIP response, which remains capped at 128 MiB total. Each asset is capped at 64 MiB. Function execution, including sending the response, is limited by Vercel's configured maximum duration.

## Windows desktop app

The browser defaults to the browser's configured Downloads location; browser security does not reveal its full path. The Windows desktop app defaults to the user's Windows Downloads folder, displays its full path, and saves files there unless another folder is selected. The dashboard also lets users cancel an active process or clear all inputs and results.

- Run the app locally during development with `npm run desktop`.
- Build the Windows x64 NSIS installer and portable executable with `npm run desktop:package`; artifacts are written to `dist-desktop`. The setup wizard includes a welcome page, an "I Agree" installation-agreement step, an installation-directory step, and branded completion pages. The uninstaller has its own branded wizard and success message.
- The desktop app loads the production website at `https://3zane.vercel.app/` for metadata inspection, Turnstile verification, and downloads. The dashboard has Dashboard, Direct ID, Published Assets, Logs, Access, Accounts, and Live status views. Its frameless title bar includes a draggable strip that leaves the native window controls clear.
- Desktop updates are published to the public `zanesirusen/3Zane-Asset-Downloader-Release` repository's `desktop-latest` GitHub release. If a hosted UI update requires desktop bridge methods missing from an older installed app, Accounts shows an update notice with the release link; install the latest setup build once to restore compatibility.
- Roblox cookies and Open Cloud API keys entered in Accounts are encrypted through Electron `safeStorage` on the desktop device. Accounts displays the detected cookie profile (avatar, display name, username, and user ID), credential status, and the selected user/group destination for automatic republishing. The UI never reads a saved Open Cloud API key back; Electron uses it directly for Roblox requests. The Roblox cookie is retrieved only for a requested download and sent through the existing download endpoint. Browser mode does not persist credentials; a cookie entered there is held in tab memory only, and Open Cloud publishing is unavailable.
- Accounts checks the saved Roblox cookie against Roblox's authenticated-user and group-membership endpoints, then lets the user select the cookie account or one of its groups as the destination for automatic republishing. This identifies which user/groups belong to the Roblox session—not who owns the Open Cloud API key. Roblox does not expose the API key owner or all of its grant permissions through an endpoint usable here; key ownership/scopes remain separate and Roblox confirms permission when publishing. A membership list does not prove that the API key can publish to a particular group.
- Successful auto-publishes with a confirmed Roblox asset ID are saved to a local Published Assets library under Electron user data. The library supports search, type/folder/tag filters, multi-select, copy, CSV/TXT/Luau/custom-template export, duplicate-name hints, folder/tag organization, and removing local records without deleting Roblox assets. TXT export is available as plain IDs or as named `{ "name", id }` rows. Failed or still-pending publishes are not added.
- The Dashboard shows the verified cookie account's Roblox display name and username. Its avatar is loaded from Roblox's public thumbnail endpoint without sending the session cookie. `FREEMIUM` is a static UI label, not a verified subscription, entitlement, or usage quota.
- In the desktop Direct ID flow, successfully downloaded assets are automatically republished as new assets using the saved Open Cloud API key and selected user/group destination, without an extra confirmation prompt or manual file picker. The app reads each saved file sequentially, uses an imported named-row title when provided (otherwise the original Roblox filename), and uses the original description and supported asset type from metadata. Logs show the original ID alongside the new ID or operation result. Missing metadata, unsupported types, files over 20 MB, missing credentials, and Roblox permission failures are explicitly reported; the original download remains saved. This does not transfer ownership of an existing asset or update its content. Roblox API keys are equivalent to passwords: use a narrowly scoped, expiring key and keep it private. See [Roblox Open Cloud Assets API](https://create.roblox.com/docs/cloud/guides/usage-assets) and [API key security guidance](https://create.roblox.com/docs/cloud/auth/api-keys).
- The selected folder path and downloaded file bytes are handled by the desktop app on the user's computer and are not sent to the server. The API key is never sent to Vercel; publishing requests go directly from Electron to `apis.roblox.com`.
- The source repository is [zanesirusen/3Zane-Software](https://github.com/zanesirusen/3Zane-Software) and should remain private. After a push to `main`, GitHub Actions builds an NSIS installer and portable EXE/ZIP from that private source and publishes only the download artifacts and updater feed to the public [zanesirusen/3Zane-Asset-Downloader-Release repository](https://github.com/zanesirusen/3Zane-Asset-Downloader-Release/releases/tag/desktop-latest). Configure a `DESKTOP_RELEASE_TOKEN` Actions secret with Contents write access to the public release repository. Install `3Zane-Asset-Downloader-Setup.exe` once to enable automatic update checks at startup; existing installations configured for the old private release repository must install this public-feed setup build once, after which downloaded updates install when the app is closed. Portable ZIP users must download each new ZIP manually. The ZIP includes brief Indonesian instructions. The website's delivered frontend code remains visible to browser users even when its source repository is private.
- The desktop app first displays a separate native startup window with clear connection and loading stages while it connects to the production website. It opens the dashboard only after the page is ready and the startup animation has been visible for at least 4.5 seconds.

## Development

- Node.js 24.x
- `npm install`
- `npm test`
- `npm run desktop`

The local API/worker stack, SQLite database, local console, and associated secrets are not part of this Vercel deployment.
