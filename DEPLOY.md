# Deployment: Vercel (frontend) + AWS EC2 (backend)

```
Browser -> Vercel (static: demo-app/web) --API calls--> https://api.<your-domain> -> Caddy -> FastAPI :8000
                                                                                     |- Postgres (local)
                                                                                     '- Ollama client -> Ollama cloud (gpt-oss:120b-cloud)
```
The backend (`demo-app/server.py`) is required: it holds accounts/login, Postgres, resume parsing,
interview + coding sessions, reports and the Resume Builder API (`/resume-api`). The frontend alone cannot log in.

## Backend on EC2 (summary)
1. Ubuntu 24.04, `t3.medium`, 20 GB, Elastic IP. Security group: 22 (your IP only), 80, 443. Never open 8000/5432/11434.
2. `sudo apt install -y python3-venv python3-pip git postgresql curl` and
   `curl -fsSL https://ollama.com/install.sh | sh && ollama signin` (the 120B model runs on Ollama's cloud, so no GPU).
3. Create DB + user, read-only GitHub deploy key, `git clone`, `python3 -m venv .venv && pip install -r demo-app/requirements.txt`.
4. `cp demo-app/.env.example demo-app/.env` and fill in: `PGPASSWORD`, `DEMO_AUTH_SECRET` (random), and
   `CORS_ORIGINS=https://<your-vercel-domain>`. Leave `SSO_SHARED_SECRET` empty (SSO stays disabled).
5. Run `python demo-app/server.py` under systemd; put Caddy in front for HTTPS:
   `api.<your-domain> { reverse_proxy 127.0.0.1:8000 }` (DNS A record -> Elastic IP).
6. Check `https://api.<your-domain>/api/health` -> `{"ok":true,"ollama":true,...}`.

## Frontend on Vercel
- Project settings: **Root Directory** `demo-app/web`, **Framework Preset** Other (`vercel.json` supplies the build command).
- **Environment variable:** `API_BASE_URL=https://api.<your-domain>` (no trailing slash). The build writes `config.js` from it.
- Redeploy after changing the variable. Every push to `main` redeploys automatically.

## Security notes
- Never commit `.env`; only `.env.example` is tracked. Set `CORS_ORIGINS` and `DEMO_AUTH_SECRET` on any public server.
- `runner.py` executes candidate code as a process on the server. Do not expose coding rounds publicly without sandboxing
  (run as an unprivileged user with no cloud credentials, or move to Judge0).
- Ollama cloud models need an Ollama account with available usage (otherwise AI calls return 402).
