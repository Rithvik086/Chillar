# Backend completion report

Phase B, 25 December 2026.

## Summary

The backend is complete for the agreed scope, and screens can be built against [FRONTEND_API_CONTRACTS.md](FRONTEND_API_CONTRACTS.md). All 211 automated tests pass, including the full acceptance scenario through the app's own services.

The Phase B migrations are on the live project, and its schema matches the tested one.

**Nothing has been run on a device yet.** Google sign-in and the changed Create Group form were checked by the compiler and an Android export only.

This is not a claim that the app is ready for production.

## What was built

| Area        | New in Phase B                                                                             | Already there and verified                   |
| ----------- | ------------------------------------------------------------------------------------------ | -------------------------------------------- |
| Profile     | Read and update; phone numbers hidden; https pictures only                                 | Creation on sign-up                          |
| Groups      | Edit, archive, saved type, safe retries, one-request list with balances                    | Atomic creation with the creator as admin    |
| Members     | Leave, remove, change role, automatic new admin                                            | 20-member limit                              |
| Invitations | Create, link, preview, list, revoke; single-use; tokens made and hashed in the database    | Joining, expiry                              |
| Expenses    | Pages, saved split inputs, conflict detection, rules for former members, messages by field | Atomic create, edit and void; several payers |
| Balances    | Derived in one request, including former members                                           | Calculation and suggestions                  |
| Payments    | Cancel, pages, pending list across groups                                                  | Record, confirm, reject                      |
| Activity    | Feed for one group or all; group, member and cancellation events                           | Expense and payment events                   |
| Errors      | One `ServiceError` for every service, with `kind`, `reason` and `fields`                   |                                              |

The core gained `calculateSplit`, `formatPaise` and percentage conversion. Existing calculations did not change.

Existing screens keep their design. Create Group now saves the type and is safe to retry, and Home no longer downloads every expense.

### Removed

- The database functions `create_expense` and `update_expense`. The app never called them, and they could not prevent duplicates or conflicting edits.
- Direct table updates by clients for groups, members, invitations and payments. Functions replace them.

## Problems found while building

| Problem                                                                                                                                                  | Result                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Rebuilding the database on a new Supabase project would have given signed-out and signed-in clients broad table rights. The live project is not affected | Fixed in the baseline. The tests now start from the same defaults |
| Anyone could ask whether a given person was in a given group, if they knew both IDs                                                                      | Fixed: answers only about yourself or your own groups             |
| Group members could read each other's phone numbers                                                                                                      | Fixed                                                             |
| A member could be charged in the moment between leaving and an expense being saved                                                                       | Fixed with a lock on the group                                    |

## Migration status

| Migration                                            | Live project                                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `20261110023000`, `20261110024000`, `20261225120000` | Applied                                                                            |
| `20261101000000_baseline`                            | Recorded as applied, and never run there: the live project already had this schema |
| `20261226090000`, `20261226091000`, `20261226092000` | Applied on 25 December 2026                                                        |

The three new migrations delete no rows. Before being applied, they were tested on:

- plain PostgreSQL 17, from an empty database
- Supabase's own Postgres 17 image, as the ordinary `postgres` role, with an identical resulting schema
- a database that stopped at Phase A and held a group, an expense and an invitation: row counts and balances were unchanged

Checked on the live project afterwards:

- The one user, one group and one membership are unchanged. There were no expenses, payments or invitations.
- Columns, constraints, indexes, policies, triggers, functions and permissions are identical to the tested schema.
- Signed-out requests are refused for the seven tables and three functions tried.

Signed-in use of the live project has not been tested, to avoid creating test records there.

## Tests

| Suite          | Tests                | Runs against                                        |
| -------------- | -------------------- | --------------------------------------------------- |
| Financial core | 37                   | Code only                                           |
| Services       | 74                   | Simulated responses                                 |
| Database       | 92                   | A real PostgreSQL 17                                |
| API            | 8                    | The app's services, a real PostgREST and PostgreSQL |
| **Total**      | **211, all passing** |                                                     |

| Command            | Runs                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `npm test`         | Everything. The API suite is reported as skipped until PostgREST has been downloaded     |
| `npm run test:db`  | Database and API suites                                                                  |
| `npm run test:api` | API suite. Downloads PostgREST the first time (Linux x64; elsewhere set `POSTGREST_BIN`) |

The concurrency tests were checked by removing the locks they protect: each removed group of locks made between one and three tests fail.

The acceptance scenario covers all 18 steps, ending at Alice 0, Bob −₹100, Charlie +₹500 and David −₹400. Further scenarios cover editing, voiding, invalid invitations, rejected and cancelled payments, and simultaneous requests.

## Other checks

| Check                       | Result                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------- |
| Typecheck, all workspaces   | Pass                                                                                      |
| `npm run build`             | Pass                                                                                      |
| `expo config`               | Pass                                                                                      |
| Android Expo export         | Pass                                                                                      |
| `git diff --check`          | Pass                                                                                      |
| `expo-doctor`               | 3 of 20 fail, the same as before Phase B                                                  |
| `expo install --check`      | 8 packages behind. It was 7; `expo-crypto` is now listed because the app uses it directly |
| App on a device or emulator | **Not run**                                                                               |
| Google sign-in              | **Not run**                                                                               |
| Shared package tests        | None exist. The package holds two types                                                   |

`expo-crypto` was already installed as part of `expo-auth-session`, so this adds no native code.

## Known limitations

- **Invitation links** use `chillar://`, which many chat apps do not make tappable. Web links need a domain.
- **Profile pictures** cannot be uploaded. The Google picture is used, or initials.
- **Accounts** cannot be deleted. App stores generally require this for apps with accounts.
- **Live updates** are not used. Screens reload on focus.
- **The group screen** still loads the whole history of a group. Paged functions are ready for its redesign.
- **Sessions** are stored unencrypted on the device (SEC-02 in the audit).
- **Tests do not run automatically** on GitHub, and there are no tests for screens or hooks.
- **Receipts** have a database column but no feature.

## Product decisions

Decided on 25 December 2026: settle before leaving or removal, automatic new admin, single-use invitations, cancelling by the sender, archiving, and saving the group type.

Still open. The backend uses the default until told otherwise:

| Question                                                               | Default                    |
| ---------------------------------------------------------------------- | -------------------------- |
| Is ₹100 crore the right limit for one record?                          | Enforced                   |
| Should overpaying be allowed?                                          | Yes                        |
| May an expense be voided if that would give a former member a balance? | No. Invite them back first |
| May any admin remove or demote another admin?                          | Yes                        |
| Should a pending payment expire?                                       | No                         |
| Is 7 days, and at most 30, right for invitations?                      | Yes                        |
| Which domain should invitation links use?                              | None yet                   |

## Frontend readiness

| Ready to build                                                                                                                                                                 | Needs something first                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Home, Groups, Create Group, Group Detail, Members, Invite Members, Add, Detail and Edit Expense, Balances, Settle Up, Payment Confirmation, Payment History, Activity, Profile | Join Group: a `join/[token]` route, and keeping the link through sign-in |

Suggested order: test the current app on a phone, update the Expo packages, then build the screens.
