// Runtime configuration for the browser app. Loaded before app.js.
//
// apiBase: where the backend API lives.
//   ""                         -> same origin (running `python demo-app/server.py` locally)
//   "https://api.example.com"  -> backend on another host (e.g. static site on Vercel, API on EC2)
// allowUrlSso: leave false. true lets ?username=... in the URL sign a user in, which is only
//   safe for a private/embedded setup (the backend must also have SSO_SHARED_SECRET set).
window.APP_CONFIG = {
  apiBase: "",
  allowUrlSso: false,
};
