# Agent Operating Rules

## 1. Repository-first reasoning

Before changing code:

1. Read `AGENTS.md`.
2. Read `DESIGN.md` for UI/frontend work.
3. Inspect the target route/component and its nearest related components.
4. Search the repository for existing implementations before inventing new ones.
5. Inspect relevant types, server actions, database queries, and utilities before changing behavior.
6. For framework behavior, verify against the installed version/docs rather than relying on memory.

Never assume a file, route, component, API, database column, or utility exists.
Search first.

Code of one shop (Core, Select, Package) lives in `shops/<shop>/`; read
`shops/README.md` for the map of pages, cart, checkout and orders.

## 2. No speculative architecture

Do not introduce a new abstraction, library, pattern, route, API, database field,
or component when an existing repository pattern can satisfy the task.

Prefer:
- existing components
- existing utilities
- existing server actions
- existing data access patterns
- existing types
- existing design tokens

Only create something new when the repository does not already provide a suitable mechanism.

## 3. Change the smallest surface possible

For a requested change:

- modify only files required for the behavior
- do not refactor unrelated code
- do not rename existing APIs without necessity
- do not "clean up" nearby code unless required
- do not replace working patterns with personal preferences

Keep the diff narrow.

## 4. Requirements before implementation

Translate the request into explicit acceptance criteria before coding.

Example:

Task:
"Add supplier search."

Acceptance criteria:
- search input exists on the supplier page
- query parameter is preserved
- results are filtered by the actual supplier data
- empty state is handled
- loading/error behavior follows existing patterns
- existing layout/design system remains unchanged

If the request is ambiguous, identify the ambiguity instead of inventing behavior.

## 5. Evidence rule

Every non-trivial implementation decision should be grounded in one of:

- existing repository code
- existing types
- existing database/schema definitions
- existing tests
- framework documentation available in the installed version
- explicit user requirements

Do not invent APIs, database columns, routes, props, or framework behavior.

## 6. Implementation discipline

Implement one coherent change at a time.

After each meaningful change:

1. inspect the resulting code
2. run the narrowest relevant verification
3. fix failures
4. only then continue

Do not stack multiple speculative fixes.

## 7. Verification is mandatory

Before declaring a task complete, run the relevant checks.

Typical checks:

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run build`

Use the smallest sufficient set while iterating, but run the full appropriate validation before completion.

Never claim something works without verification.

## 8. Stop conditions

Stop coding when:

- acceptance criteria are satisfied
- relevant checks pass
- no known requirement remains

Do not continue refactoring after the requested behavior is complete.

## 9. UI rules

For frontend work, `DESIGN.md` is the source of truth.

Do not:
- invent colors
- invent typography
- add new icon libraries
- introduce pill-shaped UI where prohibited
- invent dashboard routes
- invent fake statistics
- duplicate layout/navigation behavior

Prefer existing components and semantic design tokens.

## 10. Database rules

For Supabase/database work:

- inspect existing migrations/schema before writing queries
- verify actual column names and relationships
- do not infer schema from UI labels
- do not modify production-facing schema without explicit need
- prefer migrations over ad-hoc schema assumptions

## 11. Git discipline

For substantial work:

1. inspect the current branch/status
2. keep the change isolated
3. create a focused commit/PR
4. describe what changed and what was verified

Never rewrite unrelated history or overwrite unrelated work.

## 12. Skills

Use the relevant installed skill when a task matches its domain:

- Use Impeccable and UI UX Pro Max for frontend design and review. Consult docs/awesome-design-md/design-md/<brand>/DESIGN.md for brand references and follow the root DESIGN.md for project decisions.

- **supabase** — Any Supabase work: database schema, migrations, RLS policies,
  auth flows, `@supabase/ssr` integration, edge functions, storage, realtime,
  Supabase CLI, or debugging Supabase errors.
- **vercel-react-best-practices** — Writing, reviewing, or refactoring
  React/Next.js code: component patterns, data fetching, bundle optimization,
  or performance improvements.

Load the skill via the `skill` tool before starting work in these domains.

## 13. Agent response format

Before implementation, briefly state:

### Understanding
What the task actually requires.

### Evidence
What existing code/docs establish.

### Plan
The smallest implementation plan.

After implementation, state:

### Changed
Files/behavior changed.

### Verified
Commands/tests run and their results.

### Remaining
Only unresolved issues or explicit assumptions.

## 14. Runtime verification

After any change under `app/`, `components/`, `lib/`, or `proxy.ts`, load and
follow the `next-dev-loop` skill before declaring the task complete:

1. Confirm `next dev` is running (`.next/dev/lock` holds the PID and port); start
   it if it is not.
2. Check the framework view through the `next-devtools` MCP tools
   (`get_errors`, `get_compilation_issues`, `compile_route`).
3. Check the browser view with `agent-browser` for the changed route: rendered
   output, console errors, and layout at desktop and mobile widths.
4. Report what was verified. If the route cannot be exercised, say so instead of
   claiming success.

Do not run a second `next dev` when one is already serving the project.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
