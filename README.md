# SCOT Campus ERP

Campus ERP workspace with a Next.js UI and a NestJS API.

## Production (Linux VM)

The VM only needs Docker. Caddy publishes ports 80 and 443. Postgres, the API, and the site stay on a private network. The API applies the database schema on startup and refuses the local demo password.

On the VM, as the deploy user:

```sh
sudo mkdir -p /opt/scot-erp
sudo chown "$USER" /opt/scot-erp
```

Copy `env.production.example` to `/opt/scot-erp/.env.production`. Set a long letter-and-number password, `CORS_ORIGINS` to the site origin (for example `http://YOUR_VM_IP`), and `NEXT_PUBLIC_API_URL` to that same host plus `/api`. Use `SITE_ADDRESS=:80` for an IP. Use a domain name in `SITE_ADDRESS` when you want HTTPS.

A first boot on the VM, from a clone of this repo:

```sh
docker compose --env-file /opt/scot-erp/.env.production -f docker-compose.prod.yml up -d --build
```

Pushes to `Disitha` run GitHub Actions. Add repository variable `NEXT_PUBLIC_API_URL` (the same `/api` URL). Add secrets `VM_HOST`, `VM_USER`, and `VM_SSH_KEY`. Optional secrets: `VM_SSH_PORT` (default 22) and `VM_PATH` (default `/opt/scot-erp`). The workflow publishes images to GHCR and updates the VM. The VM must already contain `.env.production`. The deploy job masks those secrets in the log, deletes the SSH key when the job ends, and logs Docker out of the registry on the VM.

Uploads are checked before they are stored. Executable names and executable file signatures are rejected, and the file bytes must match the declared type (JPG, PNG, WEBP, PDF, DOC, DOCX, or a real spreadsheet/CSV for staff import). The production stack runs ClamAV and refuses the upload if that scanner is down. Locally, signature checks always run; set `CLAMAV_HOST=127.0.0.1` after `docker compose up` to scan as well.

The site sends a Content-Security-Policy plus `X-Content-Type-Options`, `X-Frame-Options`, and `X-XSS-Protection`. The API sends its own policy that allows no scripts, frames, or embedded objects. `X-XSS-Protection` is `0` because current browsers removed the old XSS filter and that header is unsafe when left on.

## CI

Pushes and pull requests to `Disitha` and `main` run tests, ESLint, production builds, Gitleaks, dependency audit, license checks, CodeQL, and a Trivy scan of the container images. CodeQL writes its findings in the workflow log. Dependabot opens weekly update pull requests. Deploy stays manual until the public API address exists: open Actions, choose Deploy, and run it after `NEXT_PUBLIC_API_URL` is set.

## Secrets

Passwords, `.env` files, SSH private keys, and cloud tokens stay out of git. Copy `backend/.env.example` and `frontend/.env.example` for local work, and `env.production.example` on the VM. Put `VM_SSH_KEY` and the database password in GitHub secrets or the VM env file.

A pre-commit hook blocks secret files and common tokens. After cloning, turn it on once:

```sh
git config core.hooksPath .githooks
```

GitHub Actions runs the same check on every pull request and on pushes to `Disitha` and `main`. The local demo password `scot123` is allowed only for the development database.

## Structure

```
/
├── frontend/    Next.js App Router (UI only)
├── backend/     NestJS API (starter app, no ERP modules)
├── .gitignore
└── README.md
```

## Frontend

```sh
cd frontend
npm install
npm run dev
```

Runs at [http://localhost:3000](http://localhost:3000).

Screens:

- `/` — Employee overview
- `/admin` — HR & assets
- `/helpdesk` — IT helpdesk

The UI uses local sample data only. It does not call the backend.

## Backend

```sh
cd backend
npm install
npm run start:dev
```

Runs at [http://localhost:3001](http://localhost:3001).
