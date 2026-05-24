# Implementation Instructions and Notes

## Assignment Understanding

The assignment asks for a backend API for IssueFlow, a lightweight issue-tracking system. The system needs to support users, projects, tickets, comments, mentions, dependencies, attachments, audit logs, CSV import/export, soft delete/restore, auto-assignment, and overdue auto-escalation.

I understand the implementation in this submission and can explain how the main flows work:

- Requests enter Nest controllers.
- A global JWT guard protects endpoints except login and health check.
- DTO validation checks request shape and enum values.
- Domain services enforce business rules and persist data with TypeORM. `IssueflowService` is a thin facade that delegates to focused services.
- PostgreSQL stores users, projects, tickets, comments, dependencies, attachments, audit logs, revoked tokens, and project membership.
- Audit logs are written for state-changing operations using the authenticated JWT subject as actor.

## Implementation Plan Used

1. Read the provided requirements and starter project.
2. Use the TypeScript/NestJS starter because it matched the requested backend stack.
3. Define TypeORM entities for the domain.
4. Add DTO validation for incoming requests.
5. Implement REST controllers matching the required endpoint structure.
6. Implement service logic for lifecycle, dependencies, mentions, attachments, soft delete, import/export, audit logs, workload, auto-assignment, and escalation.
7. Add JWT authentication and a global guard.
8. Add optimistic concurrency for ticket and comment updates.
9. Add focused unit tests for the important business rules.
10. Add an e2e workflow test that exercises authentication, user/project/ticket creation, auto-assignment, and lifecycle validation through HTTP against PostgreSQL.
11. Add a CI workflow that starts PostgreSQL and runs lint, unit tests, build, and e2e tests.
12. Verify lint, unit tests, build, and e2e tests locally.
11. Update documentation with run steps, AI usage, and architecture notes.

## Key Design Choices

- PostgreSQL is used because the domain is relational: users, projects, tickets, comments, blockers, and audit logs have clear relationships.
- TypeORM is used to keep schema and persistence close to the TypeScript domain model.
- JWT is used for endpoint protection.
- Logout is implemented by persisting revoked token hashes.
- Passwords are stored with salted PBKDF2-SHA256 hashes.
- Ticket and comment updates require a `version` field to prevent simultaneous stale updates.
- Soft delete uses `deletedAt` rather than hard deletion.
- Attachments are stored in PostgreSQL as `bytea` for homework simplicity.
- Project membership is explicit so auto-assignment only considers developers in the project.

## Known Production Improvements

- Split the domain services into separate Nest modules if the codebase grows further.
- Replace `synchronize: true` with TypeORM migrations.
- Move auto-escalation into a worker or scheduled job process.
- Store attachments in object storage such as S3 instead of PostgreSQL.
- Add Swagger/OpenAPI documentation.
- Add broader e2e tests for every endpoint.
- Add request-level authorization checks beyond authentication.
- Add CI for lint, test, build, and e2e.

## Verification Commands

```bash
npm run lint
npm test -- --runInBand
npm run build
npm run test:e2e
```
