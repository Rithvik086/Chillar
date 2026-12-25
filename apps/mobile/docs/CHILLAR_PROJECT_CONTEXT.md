# Chillar — Engineering project context

## 1. Purpose and authority
Chillar is an Indian expense-sharing application inspired by Splitwise. This document records product decisions and reported implementation history for a coding agent taking over the repository. It is not a verified snapshot of the current checkout. Inspect actual code, migrations, generated types and deployed schema before changing anything. Preserve working features; resolve discrepancies explicitly. Never treat a proposed feature as already implemented.

A Phase A audit on 25 December 2026 checked this document against the repository. See docs/AUDIT_REPORT.md and docs/BACKEND_GAP_ANALYSIS.md at the repository root. Statements marked "Audit:" below come from it.

## 2. Product requirements
- Android and iOS from one Expo React Native TypeScript codebase; INR only, Indian currency formatting, UPI-friendly settlement experience.
- Google OAuth only; no password, SMS or phone OTP flows. Supabase Auth UUID is the identity.
- Groups with at most 20 active members; creator is an admin. Shareable invitation links and QR codes; secure acceptance and membership validation.
- Group expenses support equal, exact, percentage and shares splits, including multiple payers. Payers and participants are independent sets.
- Only expense creator or group admin may edit/void an expense, subject to server authorization.
- Settlements record payments between members; recording a UPI payment is not verification that money actually moved. Recipient confirmation is required before a payment affects balances.
- Home shows financial summary, groups and recent activity. Add Expense belongs within a group. Group creation and joining belong in Groups or relevant empty states. No inert actions or fabricated data.

## 3. Architecture and conventions
- Monorepo: apps/mobile (Expo Router routes in app/, feature code in src/), packages/core, packages/shared, packages/schemas, supabase/ (migrations, config.toml, schema.sql). Inspect actual paths. apps/backend is reportedly unused; do not revive it or introduce a separate Java/Node server without a demonstrated need and approval. Audit: confirmed unused, as is packages/schemas.
- Supabase provides Postgres, Auth, RLS, Realtime and Storage as needed. Persisted expenses, payers, splits and confirmed payments are financial source of truth. Derived balances are calculated using @chillar/core, not persisted as authoritative balances.
- Use @/ for mobile src imports; preserve @chillar/core, @chillar/shared and @chillar/schemas workspace imports. Keep route files thin, feature modules cohesive, shared UI reusable. Avoid monolithic screens and unnecessary abstractions.
- Generated database types reportedly live at apps/mobile/src/types/database.types.ts. Regenerate after schema changes using the established workflow.
- Supabase CLI available via npx supabase. Docker Desktop previously installed. One linked remote project is the active development environment; verify link before any write. Audit: the Supabase CLI labels this project "production", and its schema matched supabase/schema.sql when compared on 25 December 2026. Do not assume it is disposable. Never commit credentials, use a service-role key in mobile, reset remote data, or apply destructive migrations without explicit approval. Prefer local migration tests, review SQL, then request permission for remote changes. Prior approval for a single trigger fix does not authorize future migrations.

## 4. Financial invariants (non-negotiable)
- Store INR in integer paise; no floating-point money arithmetic. Validate safe integers and bounds at every trust boundary. Use exact decimal parsing and BigInt intermediate arithmetic where needed. Percentage inputs use exact basis points. Deterministic rounding must conserve the expense total.
- For each expense, sum of payer contributions = sum of participant shares = expense amount. Unique payer and participant IDs within each set; payer amounts positive, shares nonnegative; active eligible group members at creation/update. Preserve historical records when members leave.
- Legacy expenses.paid_by is not authoritative. expense_payers is authoritative. Never calculate from both and double-count.
- Balance convention: positive = receivable; negative = payable. Sum of all member net balances per group must equal zero. Example: four members each owe INR 400; Bob paid 300, Charlie paid 1300; Alice -400, Bob -100, Charlie +900, David -400.
- Confirmed payment from debtor to creditor increases debtor net balance and decreases creditor net balance by the amount. Pending, rejected, cancelled payments and voided expenses do not affect balances.
- Debt simplification must conserve balances and be deterministic; it is a suggested settlement allocation, not a new financial transaction. Do not confuse net position with gross amounts owed and owing. For dashboard, sum positive and negative per-group net positions separately if labeling them as such; if showing counterparty-level amounts, define and test the exact allocation semantics. Never derive both gross values from one overall net number.
- Atomic expense creation/update/void; server-side authorization and validation. Durable idempotency for payment creation and other retry-sensitive writes; client loading guards alone are insufficient. Handle concurrent requests, status transitions, retries and stale state explicitly.

## 5. Reported database and integration state
Nine tables were reported: profiles, groups, group_members, group_invites, expenses, expense_payers, expense_splits, payments, activity_events. Inspect actual constraints, indexes, grants, triggers, functions and policies.
- profiles: id, full_name, avatar_url, phone, created_at, updated_at. Email resides in auth.users. handle_new_auth_user() reportedly maps Google avatar_url or picture and creates profile.
- expense_payers: unique expense/user, amount_paid_paise > 0. expense_splits: unique expense/user, share_amount_paise >= 0. Multi-payer migration reportedly applied. RLS enabled; direct payer writes revoked.
- Reported RPCs: create_expense_multi, update_expense_multi, legacy wrappers, void_expense, accept_group_invite, can_manage_expense. Inspect signatures and permissions rather than inventing replacements. Audit: create_group also exists. The applied migration 20261225120000_phase_a_hardening.sql adds record_payment and an optional request ID on create_expense_multi.
- payments: from_user_id, to_user_id, amount_paise, method, status (pending/confirmed/rejected/cancelled). Reported flow inserts pending; recipient confirms/rejects. Cancellation previously unsupported by RLS. Durable cross-call idempotency was missing; verify current state. Audit: confirmed missing; now added; payments are created only through record_payment.
- Group creation must atomically create group and creator admin membership. A recent Copilot task proposed a surgical migration hardening the existing creator-admin trigger so membership insertion works under RLS. User approved proceeding with that specific migration; successful application and verification have NOT been established in this handoff. Inspect migration history and actual behavior. Reuse existing trigger/RPC if correct; do not duplicate membership creation. Audit: the trigger and create_group are correct and atomic on a local PostgreSQL 17; both are deployed remotely.

## 6. Reported implementation history
- Core: money parsing, equal/exact/percentage/shares splits, multiple payers, balances, debt simplification, settlement application, domain validation. Earlier report: 15 tests passed.
- Expense reads: expense.types.ts, expense.validation.ts, expense.mapper.ts, expense.repository.ts and mapper tests. Validates IDs, INR, split types, counts, uniqueness, safe paise and totals; excludes voided expenses by default. Earlier report: 4 focused tests passed.
- Expense mutations: expense.errors.ts, expense.mutations.ts and tests. Uses multi-payer RPCs and refetches persisted records. Earlier report: 26 tests passed.
- Balance and settlement services and tests: active expenses, confirmed payments only, local derivation. Earlier report: 35 tests passed. These counts are historical, may overlap, and are not current test results.
- Auth/navigation: AuthProvider, AuthGate, Expo Router root/auth/app layouts, Google OAuth callback chillar://auth/callback, sign-out. Callback route fixed after unmatched-route issue. Android status bar pale background with dark icons reportedly fixed. Alias reportedly configured.
- Dashboard: initial implementation was monolithic and contained inert quick actions, generic group navigation and incorrect gross balance computation. Refactor was requested; completion unverified. Audit: the refactor is complete and the balance totals were corrected. Preserve the working shell and inspect current implementation.
- Groups listing + Create Group was the most recent Copilot phase. Intended real list/search, empty/loading/error states, atomic creation, creator membership, refresh and navigation. Current completion unverified. Name/description/category constraints must match actual schema; proposed 60-character name and 200-character description are not verified DB constraints. Audit: create_group enforces 60 and 200; the table itself allows 80 and 500. Group type is not stored. Do not persist unsupported fields or invent archive states.

## 7. Remaining backend scope and acceptance criteria
Audit first, then implement only missing capabilities. Establish typed contracts for all planned screens.
- Auth/profile: session lifecycle, profile provisioning, authorized profile reads/updates, safe sign-out and user-scoped cache clearing.
- Groups: list/detail/create/update, role and membership queries, secure invite creation/acceptance/revocation/expiry, replay handling, atomic 20-member cap under concurrency. Define leave/remove/archive rules before implementing ambiguous or destructive behavior; protect historical financial records and admin continuity.
- Expenses: paginated reads, detail, multi-payer create/edit/void, authorization, validation, historical membership semantics, atomic persistence, error mapping, retry behavior.
- Balances: per-group and dashboard summaries, counterparty suggestions, confirmed settlements, deterministic ordering, no stale or cross-user leakage. Batch reads where appropriate; avoid unbounded N+1 requests.
- Settlements: authorized pending creation, durable idempotency, recipient confirmation/rejection, valid status transitions, cancellation policy if approved, concurrency safety, group membership checks. Define overpayment policy explicitly; do not silently impose a debt restriction or fabricate payment verification.
- Activity: authorized group/user activity feeds, pagination, consistent event generation for successful mutations; no duplicate or misleading events. Realtime only where justified; unsubscribe and invalidate correctly.
- Security: least privilege RLS/grants for all tables/functions, safe SECURITY DEFINER search_path and schema qualification, no arbitrary identity spoofing, invite token protection, no secrets in logs. Test nonmember, ordinary member, admin, creator, sender, recipient and unauthenticated cases.
- Testing: unit, mapper/service, local database integration, RLS negative cases, concurrent mutations and rollback, rounding/conservation, duplicate retries, malformed inputs, pagination. Run actual workspace scripts, build, mobile typecheck, Android Expo export and git diff --check. Report unavailable checks honestly.
- Deliver frontend-ready typed services, documented inputs/outputs/errors, auth/role requirements, refresh/invalidation rules and examples. No new screen implementation during backend completion except minimal compatibility repairs needed to preserve existing behavior.

## 8. Frontend direction (later phase)
Light, modern, minimal fintech. Primary #2563EB; active #1D4ED8; subtle #EFF6FF; background #F8F9FF; white surface #FFFFFF; subtle surface #F1F5F9; border #CBD5E1 or #D5DCE8; text #0F172A; secondary #475569; muted #94A3B8; positive #0D9488; negative #DC2626; warning #D97706. Hanken Grotesk for general text; JetBrains Mono for financial values where useful. Strong hierarchy, accessible contrast, compact rows, minimal shadows. No purple-heavy/dark theme, gradients, glassmorphism or excessive pills/cards. Preserve status bar styling. Stitch references exist for Home, Group Detail, Add Expense and Settle Payment; request originals when needed rather than guessing exact layouts.

Planned screen sequence: Groups/Create Group, Join Group/Invitations, Group Detail, Add Expense, Expense Detail/Edit/Void, Settlements, Activity/Profile/Notifications, production readiness. Implement screens separately after backend acceptance. Notifications, actual UPI integration, analytics and other unspecified capabilities are not automatic scope additions.

## 9. Agent operating rules
Inspect before editing; preserve unrelated user changes; do not reset the working tree. Use small coherent changes, migrations rather than ad hoc remote SQL, and explicit verification. Distinguish verified facts, assumptions, proposed decisions and blockers. Ask only for decisions that materially affect security, product semantics or irreversible actions. Never claim a test, build or deployment succeeded without evidence. Maintain an audit/remediation report and backend contract/remaining-work document in the repo so future sessions can resume without rediscovery.
