# Phase A audit report

Audit date: 25 December 2026. Starting commit: `9889b01`. Changes are on the branch `phase-a-audit`.

This report describes Phase A. Phase B has since closed DB-07, SEC-01 and APP-15, and moved `supabase/schema.sql` to `supabase/migrations/20261101000000_baseline.sql`. For the current state, see [BACKEND_COMPLETION_REPORT.md](BACKEND_COMPLETION_REPORT.md).

## Executive summary

The architecture is sound and the split calculations conserve money. The audit found nine P0 defects, all in how balances are derived, how records are read, or who may change them. The most serious made ordinary data unreadable: a group could no longer show any balance after two equal repayments, a zero share, or roughly 200 expenses split five ways.

All P0 defects are fixed, tested and deployed. One P1 item is outstanding: the database cannot be rebuilt from migrations (DB-07), because the baseline migration is still to be written.

The remote project was paused during the audit. Once restored, it was compared with the repo using read-only queries: tables, constraints, indexes, policies, functions, triggers and client privileges all matched `supabase/schema.sql`. The Phase A migration was then applied and verified.

## Verified architecture

- npm workspaces: `apps/mobile` (Expo 58, React Native 0.88, Expo Router), `apps/backend`, `packages/core`, `packages/shared`, `packages/schemas`, and `supabase/`.
- The mobile app talks directly to Supabase. `apps/backend` is a health-check stub, and `packages/schemas` only re-exports Zod. Neither is used by the app.
- `@chillar/core` holds all money logic and has no runtime dependencies. Screens call hooks, hooks call feature services, and those call shared services. No circular imports were found while reading the code; no dedicated tool was run.
- Writes to expenses go through database functions. Reads use row level security (RLS).
- `paid_by` is not used for any calculation. `expense_payers` is the only payer source.

## Baseline and final results

| Check                       | Before                 | After                                          |
| --------------------------- | ---------------------- | ---------------------------------------------- |
| Tests                       | 48 passed              | 115 passed, including 45 against PostgreSQL 17 |
| Typecheck, all workspaces   | Passed                 | Passed                                         |
| `npm run build`             | Passed                 | Passed                                         |
| `expo config`               | Passed                 | Passed                                         |
| Android Expo export         | Passed                 | Passed                                         |
| `git diff --check`          | Not run                | Passed                                         |
| `expo-doctor`               | 3 of 20 checks failed  | Same 3 fail                                    |
| `expo install --check`      | 7 packages behind      | Same                                           |
| `npm audit`                 | 9 findings, 2 critical | 7 findings, 0 critical                         |
| Remote migration history    | Could not connect      | All three migrations are recorded              |
| App on a device or emulator | Not run                | Not run                                        |

The original tests passed while several P0 defects existed. Three of them asserted the defective behaviour and were corrected: equal repeated payments were expected to fail, dashboard totals were expected to contradict each other, and suggestions depended on input order.

Two temporary checks were also run and not kept: the real services against a real PostgREST server, and a comparison of the old and new expense reads.

## Findings

Status is **Fixed** or **Open**. Database fixes (DB) are in the Phase A migration, which is deployed.

### P0: financial corruption, security, data loss

| ID     | Problem and impact                                                                                   | Root cause                                                                                               | Fix                                                                | Verified by                                                                         | Status |
| ------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------ |
| FIN-01 | Two payments of the same amount between the same people made every balance in the group fail to load | `apply.ts` identified duplicates by people and amount                                                    | Identify duplicates by payment ID                                  | `regressions.test.ts`                                                               | Fixed  |
| FIN-02 | An overpayment, or voiding an expense after it was repaid, made the group's balances fail to load    | `apply.ts` rejected confirmed payments larger than the current debt, and dropped people without expenses | The excess becomes a balance in the other direction                | `regressions.test.ts`, `balance.service.test.ts`                                    | Fixed  |
| FIN-03 | Any participant with a zero share made the group's balances fail to load                             | Negating zero gave `-0`, which validation rejects                                                        | Subtract instead of adding a negated value                         | `regressions.test.ts`                                                               | Fixed  |
| FIN-04 | Groups stopped loading at about 200 expenses split five ways                                         | The API returns at most 1,000 rows without an error, so shares were missing                              | Read each expense with its allocations, in pages by ID             | `pagination.test.ts`; 1,200 expenses read through PostgREST. Old code failed at 220 | Fixed  |
| FIN-05 | "You owe" and "You're owed" on Home were wrong and did not add up to the balance                     | Totals were summed per expense and then clamped                                                          | Sum each group's net balance (semantics below)                     | `dashboard.service.test.ts`                                                         | Fixed  |
| DB-01  | People who had left a group could still edit and void expenses they created                          | `can_manage_expense` did not check membership                                                            | Require active membership                                          | `database.test.ts`                                                                  | Fixed  |
| DB-02  | An admin who opened an invite link became an ordinary member, possibly leaving no admin              | `accept_group_invite` overwrote the role                                                                 | Existing members keep their role and do not use up the invite      | `database.test.ts`                                                                  | Fixed  |
| DB-03  | Retrying after a lost response could create a second expense or payment                              | No idempotency in the database                                                                           | A request ID per attempt, unique per user, checked by the database | `database.test.ts`, with concurrent requests                                        | Fixed  |
| DB-04  | One member could make a group unreadable for everyone with an enormous amount                        | No upper limit; large values exceed JavaScript's safe integers                                           | Limit of INR 100 crore per record                                  | `database.test.ts`                                                                  | Fixed  |

### P1: major functional and architectural defects

| ID     | Problem and impact                                                                                                                                                                                                                                                                                               | Fix                                                                                                                                                    | Status |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| DB-05  | Admins could replace a member with any other user, or change a group's owner. Users could claim any phone number, blocking its owner. Payments could be inserted with a false date. `anon` and `authenticated` held `TRUNCATE` on nearly every table; this is not reachable through the API, but it bypasses RLS | Grant only the needed columns; create groups and payments only through functions; remove unused privileges and policies                                | Fixed  |
| DB-06  | Sign-up fails if a Google name is longer than 80 characters                                                                                                                                                                                                                                                      | Shorten the name                                                                                                                                       | Fixed  |
| APP-01 | After one failed attempt, Create Group did nothing until the screen was reopened                                                                                                                                                                                                                                 | Release the submit lock on failure (`useCreateGroup.ts`)                                                                                               | Fixed  |
| APP-02 | Create Group reported failure if reading the new group back failed, inviting a duplicate                                                                                                                                                                                                                         | Return the ID from the create call                                                                                                                     | Fixed  |
| APP-03 | Returning to Home, Groups or a group showed old data, for example a missing new group                                                                                                                                                                                                                            | Reload on focus (`useFocusedResource.ts`)                                                                                                              | Fixed  |
| APP-04 | Settlements showed the wrong sign, and other people's payments appeared as your gain                                                                                                                                                                                                                             | One shared definition of impact, matching balances                                                                                                     | Fixed  |
| APP-05 | Tests and the app used the last built `dist` of the financial engine, which could be out of date                                                                                                                                                                                                                 | Tests use the source; `npm run mobile` and `npm run android` build it first. Running `expo start` directly inside `apps/mobile` still skips that build | Fixed  |
| DB-07  | The database cannot be rebuilt from migrations. Only two exist, neither creates a table, and the sign-up trigger on `auth.users` is not recorded anywhere                                                                                                                                                        | Needs a baseline taken from the remote project                                                                                                         | Open   |

APP-01, APP-03 and the navigation changes are checked by typecheck and export only. The repo has no component test setup, and no device was used.

### P2: reliability, maintainability, performance

| ID     | Problem                                                                                                            | Status                                |
| ------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| FIN-06 | Percentage splits could charge a leftover paisa to someone at 0%                                                   | Fixed                                 |
| FIN-07 | Settlement suggestions changed with the order of the input                                                         | Fixed: largest first, then by user ID |
| APP-06 | Home made eight requests per group, plus three. It now makes three in total for typical data                       | Fixed                                 |
| APP-07 | Network failures were reported as unexpected errors, and payment errors mentioned expenses                         | Fixed                                 |
| APP-08 | Retrying a confirmation that had already succeeded reported "not found"                                            | Fixed                                 |
| APP-09 | Sign-out failed offline, and signed out every device when it succeeded                                             | Fixed: affects this device only       |
| APP-10 | A failed Google callback could not be retried and left no way back. Session tokens stayed in memory after sign-out | Fixed                                 |
| APP-11 | A slow response could overwrite newer data, or show the previous group                                             | Fixed                                 |
| APP-12 | The Supabase client was untyped, and missing configuration gave an unclear error                                   | Fixed                                 |
| APP-13 | Rejected and cancelled payments were labelled "Pending"; voided expenses showed an effect on your balance          | Fixed                                 |
| APP-14 | Amounts such as INR 1,250.50 displayed as 1,250.5                                                                  | Fixed                                 |
| APP-15 | Create Group asks for a group type that is never saved                                                             | Open: product decision                |
| SEC-01 | `accept_group_invite` accepts the stored hash itself, so hashing gives no protection if the table leaks            | Open: fix with the invite feature     |
| SEC-02 | Session tokens are stored unencrypted in AsyncStorage                                                              | Open: needs a new dependency          |
| DEP-01 | Seven Expo and React Native packages are behind, and two React versions are installed (only one is bundled)        | Open: needs a device test             |
| DEP-02 | Two critical advisories, in Vite and cross-spawn                                                                   | Fixed. Seven non-critical ones remain |

`npm audit fix` was tried and reverted: it changed native Expo modules and added a second Metro version. `npm audit fix --force` was not run.

### P3: minor

- Fixed: balances of zero are labelled as settled, the greeting matches the time of day, the bottom bar highlights the current screen, and switching tabs no longer piles up screens.
- Open: `README.md` describes an architecture that is no longer planned, the root `app.json` appears unused, `androidNavigationBar` is not valid in this Expo version, and the Android package is still `com.anonymous.mobile`.

## Financial correctness

**Dashboard amounts**

- _Group balance_: what you paid minus your shares, plus confirmed payments you sent, minus those you received. Positive means you are owed.
- _You owe_: the total of groups where your balance is negative. _You're owed_: the total of groups where it is positive.
- _Total balance_: always "You're owed" minus "You owe".

Debts in both directions inside one group cancel out, because the group settles as a whole.

**Invariants.** A seeded test generates 500 random groups with equal, percentage and share splits, two payers, voided expenses and overpayments. It checks that shares total the expense, balances total zero, and following every suggestion settles the group. The database separately rejects expenses whose payers or shares do not total the amount, and a failed edit leaves the original intact.

**Dividing remainders.** Leftover paise go to participants in the order given. This is deterministic, but the same person may receive the extra paisa each time.

## Database and security

Each role was tested against PostgreSQL 17: signed out, outsider, member, admin, expense creator, payment sender and payment recipient. On the original schema, 15 of the 45 database tests failed. Four of those failed only because `record_payment` did not exist yet.

Confirmed correct in the original schema:

- Outsiders see no rows in any table, and signed-out users are denied.
- Group creation makes exactly one admin membership, and rolls back completely if that fails. There is one trigger and no competing implementation.
- Only the recipient can confirm or reject a payment, once, without changing the amount.
- The 20-member limit holds when several people join at the same moment.
- Every `SECURITY DEFINER` function sets its search path.
- No service-role key or other secret was found in tracked files.

The test database imitates Supabase's roles and `auth.uid()`. It does not reproduce every hosted default.

## Migration status

`supabase/migrations/20261225120000_phase_a_hardening.sql` was applied to the linked project on 25 December 2026. It deleted no rows. It added three columns, two indexes, two limits and one function, replaced four functions, and narrowed privileges.

Afterwards the live schema was compared with a local copy built from the repo, and all 292 items matched. The existing user and group were unchanged. `database.types.ts` was generated from the live project.

`supabase/schema.sql` is still the dump from before this migration. The database tests load it and then apply every migration.

During the audit, one `supabase migration list` call was made. The CLI tried to create its temporary login role and timed out. All later remote queries ran in read-only mode.

## Remaining risks

- Google sign-in, focus reloading and navigation need a check on a real device.
- Group creation has no request ID, so a lost response can still lead to a duplicate group.
- A member could leave in the instant between an expense's membership check and its save.
- Rules for leaving, removal and the last admin are undefined. See `BACKEND_GAP_ANALYSIS.md`.
