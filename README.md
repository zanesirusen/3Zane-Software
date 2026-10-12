# 3Zane Roblox Asset Downloader

Vercel-hosted downloader for Roblox assets that the requesting account is authorized to access. The endpoint checks metadata before downloading and streams the result to the browser. Up to five assets can be returned as a ZIP.

## Deploy to Vercel

1. Import this project into Vercel and set the project root to this folder.
2. In the Vercel project Storage tab, create a **private Vercel Blob** store and connect it to the project. Keep the generated `BLOB_STORE_ID` and `VERCEL_OIDC_TOKEN` integration enabled. The code also supports `BLOB_READ_WRITE_TOKEN` if Vercel supplies it.
3. Add `SPOOFER_API_KEY` as a Vercel environment variable. Use a long, randomly generated secret. Keep it server-side; website visitors do not need to enter or send it.
4. Deploy and open the Vercel URL.

The private Blob store contains up to ten successful Place ID hints per asset, up to 100 hints per verified asset creator/community, and a shared list of the 500 most recently successful Place IDs. The downloader tries up to 50 cached hints per asset request. Creator/community hints are looked up from Roblox asset metadata and from the discovered experience that actually worked. These are search hints, not authorization: Roblox still checks each request against the supplied cookie. File bytes and Roblox cookies are never written to Blob, a database, or disk. The result is held temporarily in Vercel Function memory and sent in the download response. The browser receives the download through the Vercel endpoint; it is not a direct Roblox-to-browser upstream connection.

A cached Place ID is only a search hint, not authorization. Roblox still checks every request using the cookie supplied for that request. Use only assets your account is allowed to access. The cookie is sent to this function and Roblox but is not logged or persisted by the application.

`SPOOFER_API_KEY` is read only by the server as a deployment configuration check; it is not a Roblox credential and is never sent to the browser or Roblox. The download page is public, so visitors provide only their own Roblox cookie and Roblox decides which assets they can access.

The per-IP request limit is best-effort and stored in the function instance's memory; it resets when Vercel recycles that instance and is not a global quota. A private Blob store is required for the shared Place ID hints. Vercel OIDC authentication is preferred and is configured when you connect the store.

## Download endpoint

The web page first calls `POST /api/inspect` to retrieve actual Roblox asset name, type, and creator metadata. The file size is not exposed by that metadata endpoint, so the UI explicitly shows it as unavailable until bytes are received; the execution log then reports the actual response byte count. The manual alternative Place ID field has been removed; the optional single Place ID field remains.

`POST /api/download`

```http
X-Roblox-Cookie: <your .ROBLOSECURITY value>
Content-Type: application/json
```

```json
{
  "assetIds": ["123456789", "987654321"],
  "placeId": "",
  "placeIdHints": []
}
```

The endpoint accepts at most five distinct numeric asset IDs and up to ten optional Place ID hints. One asset is returned as a file; multiple assets are returned as a ZIP. The current request limits are 64 MiB per asset and 128 MiB total. Function execution, including sending the response, is limited by Vercel's configured maximum duration.

## Development

- Node.js 24.x
- `npm install`
- `npm test`

The local API/worker stack, SQLite database, local console, and associated secrets are not part of this Vercel deployment.
