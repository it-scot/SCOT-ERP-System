# SCOT Campus ERP

Campus ERP workspace with a Next.js UI and a NestJS API.

## Production (Linux VM + Cloud SQL)

The VM runs the site, the API, ClamAV, and Caddy. Caddy publishes ports 80 and 443. PostgreSQL does not run on the VM. Production uses Google Cloud SQL for PostgreSQL 19. Local development stays on PostgreSQL 16, and the same Prisma schema is applied to both. The API creates the tables on startup, requires `sslmode=require`, and refuses the local demo password.

### 1. Cloud SQL

In the Cloud SQL instance (PostgreSQL 19):

1. Create a database named `scot_erp`.
2. Create a database user whose password is letters and numbers only.
3. Turn on the public IP and require SSL connections.
4. Under authorized networks, allow only the Linux VM public IP.
5. Copy the instance public IP. That address goes in `DATABASE_URL`.

Do not open port 5432 on the VM. The VM connects outbound to Cloud SQL.

### 2. Linux VM

Install Docker Engine and the Docker Compose plugin. Allow inbound TCP 22, 80, and 443. The repository is private, so sign in to GitHub before cloning, or copy this project onto the VM another way. Then:

```sh
sudo mkdir -p /opt/scot-erp
sudo chown "$USER" /opt/scot-erp
git clone https://github.com/it-scot/SCOT-ERP-System.git /opt/scot-erp
cd /opt/scot-erp
cp env.production.example .env.production
```

Edit `.env.production`:

- `DATABASE_URL` — Cloud SQL user, password, public IP, database `scot_erp`, and `sslmode=require`
- `CORS_ORIGINS` — `http://YOUR_VM_IP`
- `NEXT_PUBLIC_API_URL` — `http://YOUR_VM_IP/api`
- `SITE_ADDRESS` — `:80` until a domain is ready

### 3. Start

From `/opt/scot-erp`:

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
docker compose --env-file .env.production -f docker-compose.prod.yml ps
```

Open `http://YOUR_VM_IP`. The API health check is `http://YOUR_VM_IP/api/health` and should report the database as up.

The first start creates empty tables. It does not copy the data from this PC. To copy the current PostgreSQL 16 database, stop before the first start and restore a dump into Cloud SQL:

Use the host and port from the local `DATABASE_URL` in the dump command.

```sh
pg_dump --no-owner --no-acl --format=custom --file=scot_erp.dump "postgresql://USER:PASSWORD@127.0.0.1:5432/scot_erp"
pg_restore --no-owner --no-acl --dbname="postgresql://USER:PASSWORD@CLOUD_SQL_PUBLIC_IP:5432/scot_erp?sslmode=require" scot_erp.dump
```

Add this PC's public IP to Cloud SQL authorized networks only while running that restore, then remove it. A dump from PostgreSQL 16 restores onto PostgreSQL 19. Skip the dump when the Cloud SQL database should start empty, then from `backend/` on a machine that can reach Cloud SQL run `npx prisma db seed` with `DATABASE_URL` set to the same Cloud SQL URL. That seed creates departments, shifts, and the HR, DI, and Admin accounts. Leave `SEED_TEST_USERS` unset.

### 4. Domain, later

Point the domain's A record at the VM public IP. In `.env.production` set `SITE_ADDRESS` to the domain, `CORS_ORIGINS` to `https://the-domain`, and `NEXT_PUBLIC_API_URL` to `https://the-domain/api`. Rebuild so the site image picks up the new API URL:

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Caddy requests the certificate over ports 80 and 443.

GitHub Actions can publish later. Add repository variable `NEXT_PUBLIC_API_URL` (the same `/api` URL). Add secrets `VM_HOST`, `VM_USER`, and `VM_SSH_KEY`. Optional secrets: `VM_SSH_PORT` (default 22) and `VM_PATH` (default `/opt/scot-erp`). The workflow publishes images to GHCR and updates the VM. The VM must already contain `.env.production`. The deploy job masks those secrets in the log, deletes the SSH key when the job ends, and logs Docker out of the registry on the VM.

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
