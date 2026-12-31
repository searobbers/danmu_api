# SenPlayer on Vercel

This fork keeps the upstream LogVar sources and scheduled Fork Sync. The SenPlayer entry point in api/index.js runs in Singapore and supports title lookup, matching, episode details and comments. Configure TOKEN as a random production secret of at least 20 characters in Vercel. Do not commit its value. The player address is the production origin followed by / and the token. Re-run the search if the one-hour episode catalog has expired. Requests without a valid token and administrative routes return HTTP 404.

Upstream: https://github.com/huangxd-/danmu_api. See LICENSE for AGPL-3.0 terms. The separate Vercel adapter uses the same license.
