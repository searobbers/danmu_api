# SenPlayer on Vercel

This fork keeps the upstream LogVar sources and scheduled Fork Sync. The SenPlayer entry point in api/index.js runs in Singapore and supports title lookup, matching, episode details and comments. Configure TOKEN as a random production secret of at least 20 characters in Vercel. Do not commit its value. The player address is the production origin followed by / and the token. Re-run the search if the one-hour episode catalog has expired. Requests without a valid token and administrative routes return HTTP 404.

Upstream: https://github.com/huangxd-/danmu_api. See LICENSE for AGPL-3.0 terms. The separate Vercel adapter uses the same license.

## Multi-source catalogs

Automatic matching prefers compatible episode groups. The first group uses Tencent, iQIYI, Mango TV and Sohu. The second uses Bilibili, Dandan, Animeko and Bahamut. Each direct source stays available separately. 360 and Douban supply additional search results, including Youku when available. Search results depend on the upstream services and the deployment region.

The adapter preserves numeric episode IDs with their provider names in the server-side catalog. Clients only need the assigned episode ID. Explicitly conflicting episode numbers are kept separate during automatic merges. The upstream merger orders comments by time, deduplicates them within one minute, and uses Dandan for timeline adjustment when the alignment evidence is strong. Different cuts can still drift. The individual sources remain available for manual selection.

Upstream requests share a time budget of 2.9 seconds for automatic matching, 5.5 seconds for manual searches, and 45 seconds for loading comments. These budgets exclude client transfer and processing overhead. Comment count sampling stays off.
