# SCOT Campus ERP

Campus ERP workspace with a Next.js UI and a NestJS API.

## Production

Copy `env.production.example` to `.env.production`, set a real database password and the public site URL, then:

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Postgres stays on the private Docker network. Adminer is not included. The API refuses to start when `NODE_ENV=production` and the database URL still contains the local demo password. Apply the schema once the database is up:

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml exec backend npx prisma db push
```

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
