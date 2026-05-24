# AI Usage and Prompts

## Model and Tooling

I used OpenAI Codex, a GPT-5-based coding agent, inside the Codex desktop environment.

Tools used:

- Shell commands for reading files and running validation commands.
- `apply_patch` for code and documentation edits.
- Local project files supplied in the assignment.

No external private data sources were used. I did not use a separate plugin skill for this implementation.

## Original Prompt

```text
im interviewing for at&t graduates program
i have this home assignment
read it, do it
tell me if you have any questions or if there are any tools you need access to
```

## Important Follow-Up Review Prompts

After the first implementation, I reviewed the result against requirement comments and fixed several gaps. The important follow-up prompts were:

```text
The enum values are wrong. TicketStatus must include IN_REVIEW, TicketType must be BUG, FEATURE, TECHNICAL, and UserRole must only be ADMIN, DEVELOPER.
```

```text
No status-lifecycle enforcement at all. Status may only move forward and a ticket can't be updated once DONE.
```

```text
Dependencies don't actually block DONE. A ticket cannot transition to DONE if it has unresolved blockers, and dependencies must be in the same project.
```

```text
No concurrency / simultaneous-update protection. Tickets and comments need optimistic locking or version checks.
```

```text
Authentication is essentially decorative. Protect all endpoints using JWT.
```

```text
Attachment validation is missing. Reject files > 10 MB and reject anything outside image/png, image/jpeg, application/pdf, text/plain.
```

```text
Auto-escalation rules are incomplete. Persist is_overdue and reset auto-escalation state on manual priority changes.
```

```text
Auto-assignment tie-breaking is wrong. Ties should break by user registration order, and only project developers should be considered.
```

```text
Audit performedBy is guessed because there is no authenticated user context.
```

```text
Mentions should be newest first, and unknown usernames should not block comment creation.
```

```text
Documentation is thin; document AI usage, model, workflow, plan, and understanding.
```

## Workflow Summary

1. Inspected the TypeScript starter project and requirements.
2. Implemented entities, DTOs, controllers, service logic, JWT guard, and tests.
3. Ran lint, unit tests, build, and e2e tests after each meaningful change.
4. Compared the implementation against requirement review comments.
5. Patched mismatches in enums, lifecycle, dependencies, concurrency, auth, attachments, escalation, assignment, audit actor handling, mentions, and docs.

## Validation Performed

```bash
npm install
npm run lint
npm test -- --runInBand
npm run build
npm run test:e2e
```

Current verified state:

- Unit tests pass.
- E2E tests pass with PostgreSQL running, including an authenticated project/ticket workflow through HTTP.
- Build passes.
- Lint passes.

## Personal Understanding Statement

I understand the submitted code. The business logic is split across focused services under `src/issueflow`: auth, users, projects, tickets, comments, attachments, audit, and password handling. `IssueflowService` is only a thin facade that delegates to those services so controllers remain simple.
