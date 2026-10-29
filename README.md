# SCOT Campus ERP

Campus ERP workspace with a Next.js UI and a NestJS API. The two projects are independent and are not wired together yet.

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
