# 3Zane Roblox Asset Downloader

Vercel-hosted downloader for Roblox assets that the requesting account is authorized to access. The endpoint checks metadata before downloading and streams each requested asset file separately to the selected local folder.

## Deploy to Vercel

1. Import this project into Vercel and set the project root to this folder.
2. In the Vercel project Storage tab, create a **private Vercel Blob** store and connect it to the project. The cache uses `BLOB_READ_WRITE_TOKEN` explicitly when configured, otherwise the Blob SDK uses Vercel OIDC with the connected `BLOB_STORE_ID`.
3. Create a Cloudflare Turnstile widget for the site's domain.
4. Add `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` as Vercel environment variables. The site key is public; keep the secret key server-side. Also set `SPOOFER_API_KEY` as a long, random Vercel environment variable for the existing server configuration check.
5. Deploy and open the Vercel URL.

The private Blob store contains up to ten successful Place ID hints per asset, up to 100 hints per verified asset creator/community, and a shared list of the 500 most recently successful Place IDs. The downloader tries up to 50 cached hints per asset request. Creator/community hints are looked up from Roblox asset metadata and from the discovered experience that actually worked. These are search hints, not authorization: Roblox still checks each request against the supplied cookie. File bytes and Roblox cookies are never written to Blob, a database, or disk. The result is held temporarily in Vercel Function memory and sent in the download response. The browser receives the download through the Vercel endpoint; it is not a direct Roblox-to-browser upstream connection.

When cached hints and the authenticated account/group discovery do not work, the downloader also tries a bounded public-experience discovery flow compatible with the 3Zane My ID/Railway approach (up to ten game-list pages per creator). This fallback does not send the cookie to the public game-list endpoint; every candidate is still checked with Roblox using the caller's cookie, and Roblox remains the authority for access.

A cached Place ID is only a search hint, not authorization. Roblox still checks every request using the cookie supplied for that request. Use only assets your account is allowed to access. The cookie is sent to this function and Roblox but is not logged or persisted by the application.

`SPOOFER_API_KEY` is read only by the server as a deployment configuration check; it is not a Roblox credential and is never sent to the browser or Roblox. It does **not** authenticate or restrict calls to either API route. `/api/download` requires a valid, one-time Cloudflare Turnstile token for the configured hostname and `asset_download` action, verified server-side with `TURNSTILE_SECRET_KEY`, before it processes the Roblox request. This adds bot friction; it is not user authentication and cannot make a public endpoint impossible to discover or call. The page remains public and anyone can inspect public asset metadata at `/api/inspect`. Downloading also requires a Roblox cookie supplied by that caller, and Roblox decides which assets that account can access.

The request limit allows up to 200 requests per minute per IP and per warm function instance. It is best-effort: its counters live in function memory, reset when Vercel recycles an instance, and are not shared between separate Vercel instances. It therefore cannot guarantee a global 200-request quota across all users and instances. Turnstile protects downloads from simple automated requests, while the in-memory limit is only a secondary safeguard. A private Blob store is required for the shared Place ID hints. Vercel OIDC authentication is preferred and is configured when you connect the store.

## Download endpoint

The web page first calls `POST /api/inspect` to retrieve actual Roblox asset name, type, and creator metadata. Before downloading, it obtains a one-time Turnstile token and sends it to `/api/download`; the visible widget stays mounted until the server response so its success state is not immediately removed. The secret used to verify that token is never sent to the browser. The file size is not exposed by the metadata endpoint, so the UI explicitly shows it as unavailable until bytes are received; the execution log then reports actual response sizes. On desktop widths, equally sized download form and execution log panels appear side-by-side; on narrow screens they stack. The execution log and metadata list have fixed maximum heights with internal scrolling, so entering several asset IDs does not make the results panel grow indefinitely. A multi-asset request returns each original asset as a separate file; the UI saves every file to the selected folder rather than creating a ZIP. Users can select a local download folder in supported browsers using the File System Access API. The browser asks the user to choose and grant access to the folder; the selection lasts only for the current page session. For privacy, browsers do not reveal the absolute local path to the website, so the UI shows the selected folder's name rather than inventing a full path. Without browser support or a selected folder, downloads use the browser's configured download location. Existing filenames in the selected folder are preserved by choosing an unused numbered filename. The manual Place ID field is optional and can only be used with one asset.

`POST /api/download`

```http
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

The endpoint accepts at most 1,000 distinct numeric asset IDs and up to ten optional Place ID hints. Duplicate asset IDs are removed automatically. The web and desktop clients can import IDs from TXT, Lua, and Luau files. Lua asset fields such as `SoundId` are recognized without treating unrelated numbers (such as playback speed or image IDs beside a sound ID) as requested assets. Imported file contents are appended to the existing input, which remains editable; duplicate IDs are removed when counting and submitting. One asset is returned as a file. The web and desktop clients request multiple assets using `responseFormat: "individual"`; the server streams each separate file in input order and the clients save each file as it arrives, keeping aggregate downloads out of a single server/client buffer. Up to four asset downloads run concurrently. Clients that omit this option retain the legacy ZIP response, which remains capped at 128 MiB total. Each asset is capped at 64 MiB. Function execution, including sending the response, is limited by Vercel's configured maximum duration.

## Windows desktop app

The website uses the browser's folder picker, which intentionally does not expose the full Windows path. The Windows desktop app can display the selected full path and save the downloaded file directly to that folder.

- Run the app locally during development with `npm run desktop`.
- Build the Windows x64 NSIS installer and portable executable with `npm run desktop:package`; artifacts are written to `dist-desktop`.
- The desktop app loads the production website at `https://3zane.vercel.app/` for metadata inspection, Turnstile verification, and downloads. The Roblox cookie is sent only to the download endpoint. The selected folder path and downloaded file bytes are handled by the desktop app on the user's computer and are not sent to the server.
- Source code and releases are in the [GitHub repository](https://github.com/zanesirusen/3Zane-API-Spoofer). After a push to `main`, GitHub Actions builds an NSIS installer and portable EXE/ZIP and publishes the artifacts to the [latest Windows release](https://github.com/zanesirusen/3Zane-API-Spoofer/releases/tag/desktop-latest). When the repository Actions secret `BLOB_READ_WRITE_TOKEN` is configured with the private Blob store's read-write token, the workflow also uploads the automatic update feed to Blob. Without that secret, the release still completes but existing installed copies will not receive a new automatic update. Install `3Zane-Asset-Downloader-Setup.exe` once to enable automatic update checks at startup; downloaded updates install when the app is closed. Portable ZIP users must download each new ZIP manually. The ZIP includes brief Indonesian instructions.
- The desktop app first displays a separate native startup window with clear connection and loading stages while it connects to the production website. It opens the dashboard only after the page is ready and the startup animation has been visible for at least 4.5 seconds.

## Development

- Node.js 24.x
- `npm install`
- `npm test`
- `npm run desktop`

The local API/worker stack, SQLite database, local console, and associated secrets are not part of this Vercel deployment.
