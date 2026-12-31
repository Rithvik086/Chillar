# Backend gap analysis

> **Superseded.** This is the state before Phase B. Most gaps below are now closed, and service names have changed. Use [BACKEND_COMPLETION_REPORT.md](BACKEND_COMPLETION_REPORT.md) for open items and [FRONTEND_API_CONTRACTS.md](FRONTEND_API_CONTRACTS.md) for services.

Status after the Phase A audit, 25 December 2026. Findings such as DB-07 refer to `AUDIT_REPORT.md`.

"Verified" means tested on a local PostgreSQL 17. The Phase A migration is deployed, and the live schema matches the repo.

## Feature status

| Area             | Implemented and verified                                        | Partial                                            | Missing                                              |
| ---------------- | --------------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------- |
| Auth and profile | Profile creation on sign-up                                     | Google sign-in and sign-out (no device test)       | Profile read and update service, account deletion    |
| Groups           | Create, list, detail                                            | Rename: allowed by the database, no service        | Leave, remove, change role, archive                  |
| Invites          | Accept, expiry, use limit, revoke, member limit (database only) | None                                               | All services, token generation, link and QR handling |
| Expenses         | Create, edit, void, read one or all                             | Editing after a participant has left               | Page-by-page reads for screens, receipts             |
| Balances         | Per group, dashboard, suggestions                               | None                                               | Balances of former members on the group screen       |
| Settlements      | Record, confirm, reject                                         | None                                               | Cancel                                               |
| Activity         | Events for expenses and payments                                | Feeds are built from expenses and payments instead | Feed service; group and membership events            |

## Service contracts available now

All money is in integer paise. Expense and settlement writes throw `ExpenseServiceError`, whose `kind` is one of `authentication`, `permission`, `not_found`, `already_voided`, `conflict`, `invalid_data`, `duplicate`, `network` or `unexpected`. Reads throw the original error.

| Function                                                   | Who may call it                | Notes                                                    |
| ---------------------------------------------------------- | ------------------------------ | -------------------------------------------------------- |
| `createGroup(input)`                                       | Any signed-in user             | Returns `groupId`                                        |
| `fetchUserGroups()`                                        | Any signed-in user             | Only their active groups                                 |
| `fetchGroupDetail(groupId, userId)`                        | Active members                 |                                                          |
| `createExpense(input)`                                     | Active members                 | Requires `clientRequestId`.                              |
| `updateExpense(input)`, `voidExpense(id)`                  | Creator or admin, while active |                                                          |
| `fetchGroupExpenses(groupId, options)`, `fetchExpense(id)` | Active members                 | The first excludes voided expenses unless asked          |
| `calculateGroupBalances(groupId)`                          | Active members                 | Returns balances and suggestions                         |
| `recordSettlement(input)`                                  | Active members                 | Sender is always the caller. Requires `clientRequestId`. |
| `confirmSettlement(id)`, `rejectSettlement(id)`            | Recipient                      | Safe to repeat                                           |
| `fetchDashboard(userId)`                                   | Any signed-in user             |                                                          |

**Using `clientRequestId`:** create one UUID when the form opens and reuse it for every retry of that form. Reusing it with different details is rejected. The app needs a UUID source on the device, such as `expo-crypto`.

**Refreshing:** screens built on `useFocusedResource` reload when they gain focus. After a change on the same screen, call `refresh()`.

## Missing in the database

- A baseline migration for the existing tables, including the sign-up trigger (DB-07).
- Functions to leave a group, remove a member and change a role. These must protect the last admin. Today an admin can also reactivate someone who left, without their consent.
- A function to cancel a pending payment.
- Invites: hash the token on the server (SEC-01) and set a maximum lifetime.
- Events for group creation, joining, leaving and removal. The event types exist, but nothing records them.
- The original percentages or share weights. Only the resulting amounts are stored, so an edit form cannot show what was entered.
- Protection against two people editing one expense at once. The last save currently wins without warning.
- A request ID for group creation.

## Remaining security concerns

- Invite tokens (SEC-01) and token storage on the device (SEC-02).
- Someone removed from a group can rejoin with any invite that is still valid.
- `profiles.phone` is readable by people who share a group. It should be empty with Google sign-in, but should be hidden before it is ever used.
- `is_active_group_member`, `is_group_admin` and `can_manage_expense` answer questions about any user whose ID the caller already knows.

## Missing tests

- Screens, hooks and navigation: there is no component test setup.
- Google sign-in on Android and iOS.
- Services against a real API, as a permanent test. This was done once by hand.
- The deployed database, beyond comparing its schema.
- Continuous integration: nothing runs these checks automatically.

## Recommended order

1. Create the baseline migration.
2. Test the current app on a device, then update the Expo packages.
3. Membership rules: leave, remove, roles and the last admin.
4. Invites.
5. Payment cancellation, stored split inputs and edit conflicts.
6. Activity feed and paged reads.

Expense and settlement screens can start after step 2.

## Product decisions needed

| Question                                                           | Current behaviour                                               |
| ------------------------------------------------------------------ | --------------------------------------------------------------- |
| Is INR 100 crore the right limit for one expense or payment?       | Enforced                                                        |
| May someone pay more than they owe?                                | Yes. The excess becomes a balance the other way                 |
| May someone leave, or be removed, with an unsettled balance?       | Yes. They then lose access to the group                         |
| What happens when the last admin leaves?                           | The group has no admin                                          |
| May a removed person rejoin with an old invite?                    | Yes                                                             |
| May an expense be edited after a participant has left?             | No, not even its description. It can still be voided            |
| Who may cancel a pending payment?                                  | Nobody                                                          |
| Should a pending payment expire, or survive the recipient leaving? | It stays pending, and a recipient who has left cannot answer it |
| Should group type be saved, or removed from the form?              | It is asked for and discarded                                   |
| Should Home show debts person by person instead of net per group?  | Net per group                                                   |
