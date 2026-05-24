# IssueFlow TypeScript - Run Guide

## Prerequisites

- Node.js 20+
- npm
- Docker Desktop or another Docker engine for PostgreSQL

## Install dependencies

```bash
npm install
```

## Start the database

```bash
docker compose up -d db
```

The application reads database settings from environment variables, with these defaults:

```bash
DB_HOST=localhost
DB_PORT=5432
DB_USER=issueflow
DB_PASSWORD=issueflow
DB_NAME=issueflow
PORT=3000
JWT_SECRET=issueflow-local-secret
```

## Build

```bash
npm run build
```

## Run the application

```bash
npm run start
```

For development with reload:

```bash
npm run start:dev
```

The health endpoint is available at:

```bash
curl http://localhost:3000/
```

## Run tests

```bash
npm test -- --runInBand
```

End-to-end tests require the PostgreSQL container:

```bash
docker compose up -d db
npm run test:e2e
```

The e2e suite verifies that the app boots against PostgreSQL, JWT protection is active, and an authenticated workflow can create a developer, project, membership, auto-assigned ticket, and lifecycle update through HTTP.

## Notes

- TypeORM `synchronize` is enabled for this homework project so the schema is created automatically against the provided PostgreSQL database.
- On startup, the app creates a default admin user if one does not already exist: username `admin`, password `admin`.
- Users can be created with an optional `password`; when omitted, the default password is `secret`.
- Restore endpoints use the authenticated JWT user as the actor, and that user must be `ADMIN`.
- `POST /auth/login` returns a signed bearer token. `GET /auth/me` expects it in the `Authorization: Bearer <token>` header.
- Ticket and comment update requests intentionally require the current `version` field to enforce optimistic concurrency and prevent simultaneous stale edits. For example: `PATCH /tickets/1` with `{ "version": 1, "status": "IN_PROGRESS" }`. A PATCH without `version` is rejected even though the brief's short examples omit it.
- CSV import expects multipart form data with `file` and `projectId`.
