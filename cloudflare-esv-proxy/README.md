# Selah ESV Proxy (Cloudflare Worker)

Tiny zero-dependency Cloudflare Worker that keeps `ESV_API_KEY` securely server-side so all Selah users (Android, iOS, Desktop, and Web) get **ESV text (with Red Letters)**, **ESV Studio Audio**, and **ESV search** with zero setup.

## Deploy in 3 commands

```bash
cd cloudflare-esv-proxy
npx wrangler login
npx wrangler secret put ESV_API_KEY
npx wrangler deploy
```

After deploying, Wrangler prints your Worker URL (for example `https://selah-esv-proxy.<your-subdomain>.workers.dev`). Set that URL in `VITE_ESV_PROXY_URL` (or `CLOUD_ESV_PROXY_URL` in `src/services/bibleApi.ts`).

## Endpoints
- `GET /api/bible/status` — reports `{ esvConfigured, proxy }`
- `GET /api/bible/ESV/:bookId/:chapter` — returns parsed verses with Red Letters (cached 24h at edge)
- `GET` / `HEAD /api/bible/audio/ESV/:bookId/:chapter` — streams ESV Studio MP3 with `Range` seeking (cached 24h at edge)
- `GET /api/bible/search/ESV?q=...&limit=...&page=...` — proxies ESV search (cached 10m at edge)

> Never commit your `ESV_API_KEY` to Git. It is stored encrypted in Cloudflare via `wrangler secret put ESV_API_KEY`.
