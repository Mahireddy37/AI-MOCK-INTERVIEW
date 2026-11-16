// Vercel build step: writes config.js from environment variables set in the Vercel dashboard.
//   API_BASE_URL   e.g. https://api.yourdomain.com   (required for a split frontend/backend deploy)
// If API_BASE_URL is not set, the committed config.js is left untouched (same-origin mode).
const fs = require("fs");
const api = (process.env.API_BASE_URL || "").trim().replace(/\/$/, "");
if (!api) {
  console.warn("API_BASE_URL is not set - keeping the existing config.js (API calls will go to this site's own origin).");
  process.exit(0);
}
fs.writeFileSync("config.js", `window.APP_CONFIG = ${JSON.stringify({ apiBase: api, allowUrlSso: false }, null, 2)};\n`);
console.log("config.js written with apiBase =", api);
