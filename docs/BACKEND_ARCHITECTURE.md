# Backend architecture

Chillar has no server of its own. The app talks to Supabase: Postgres stores everything and enforces every rule, Supabase Auth handles Google sign-in, and shared TypeScript packages do the money arithmetic.

To build a screen, start with [FRONTEND_API_CONTRACTS.md](FRONTEND_API_CONTRACTS.md). For test results and open items, see [BACKEND_COMPLETION_REPORT.md](BACKEND_COMPLETION_REPORT.md).

## Layers

| Layer                    | Location                          | Responsibility                                                                |
| ------------------------ | --------------------------------- | ----------------------------------------------------------------------------- |
| Screens and hooks        | `apps/mobile/app`, `src/features` | Display, input, loading states. No Supabase queries                           |
| Services                 | `apps/mobile/src/services`        | Typed functions, form validation, error mapping, paging                       |
| Financial core           | `packages/core`                   | Splits, balances, debt suggestions, formatting. No I/O                        |
| Database functions       | `supabase/migrations`             | Every write that has a rule attached. Authorization, validation, transactions |
| Row level security (RLS) | `supabase/migrations`             | Who can read which rows                                                       |

The app checks input so that people get helpful messages. The database checks everything again, because a client can be modified.

## Schema

| Table             | Holds                                          | Notes                                                                             |
| ----------------- | ---------------------------------------------- | --------------------------------------------------------------------------------- |
| `profiles`        | Name and avatar                                | Created by a trigger on sign-up. `phone` and `upi_id` are not readable by clients |
| `groups`          | Name, description, `group_type`, `archived_at` | INR only                                                                          |
| `group_members`   | One row per person per group                   | `status` is `active`, `left` or `removed`. Rows are never deleted                 |
| `group_invites`   | Expiry, use count, SHA-256 of the token        | The token itself is never stored                                                  |
| `expenses`        | Description, amount, split type, `voided_at`   | `paid_by` is a legacy column. Nothing calculates from it                          |
| `expense_payers`  | Who paid how much                              | The only source for payers                                                        |
| `expense_splits`  | Who owes how much                              | `input_value` keeps what was typed: hundredths of a percent, or number of shares  |
| `payments`        | Recorded payments and their status             | `pending`, then `confirmed`, `rejected` or `cancelled`                            |
| `activity_events` | What happened, in order                        | Written in the same transaction as the change                                     |
| `push_tokens`     | Devices that get notifications                 | One row per device, for whoever signed in last. Not readable by clients           |
| `push_requests`   | Notifications sent to Expo                     | Kept until the answer is read, a day at most. Not readable by clients             |

`expenses`, `payments` and `groups` also store the request ID of the call that created them.

## How money flows

1. A form produces a total, who paid, and a split such as "33.33% and 66.67%".
2. `calculateSplit` in `@chillar/core` turns the split into exact paise. Leftover paise go to participants in the order given.
3. `create_expense_multi` checks the totals, checks that the shares really follow from the split type, and saves everything in one transaction.
4. Balances are added up from these records each time they are read. **They are never stored.**
5. `simplifyDebts` suggests who should pay whom. Suggestions are not records.
6. A payment changes balances only after its recipient confirms it. Chillar records what people say they paid. It does not move money or check that any moved.

**Balance** = what you paid, minus your shares, plus confirmed payments you sent, minus those you received. Positive means you are owed.

Balances are calculated in two places. The database does it for the "must be settled" rules and for fast lists, and `@chillar/core` does it for records the app has already loaded. A test compares the two on generated data.

## Invariants

- All amounts are whole paise. Nothing uses fractions of a paisa.
- One expense or payment is at most ₹100 crore.
- For each expense: total paid = total owed = amount.
- The balances of a group add up to zero.
- Voided expenses and unconfirmed payments change no balance.
- Someone who has left has a zero balance, and it stays zero.
- A group with active members has at least one admin.
- A group has at most 20 active members.

## Product rules

The rules marked * were decided by the product owner on 25 December 2026. The others are defaults, listed as open decisions in the completion report.

| Topic                        | Rule                                                                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Leaving and removal *        | Refused until the person's balance is zero and none of their payments is pending                                                                                         |
| Last admin leaves *          | The member who joined longest ago becomes admin                                                                                                                          |
| Only member leaves           | Allowed. The records remain, but nobody can open the group                                                                                                               |
| Invitations *                | Each lets in as many people as its creator chose, 20 at most, and each account once. Admins only. Changed on 31 December 2026                                            |
| Invitation expiry            | 7 days by default, 30 at most. Links from someone who stops being an admin are revoked                                                                                   |
| Removed people               | Need an invitation created after their removal                                                                                                                           |
| Cancelling a payment *       | The sender can, until the recipient answers                                                                                                                              |
| Recording money received     | The recipient can record it, and it is confirmed at once, because it only lowers what they are owed.                                                                     |
| Overpaying *                 | Allowed after a warning, also when nothing is owed. The excess is an advance: a balance in the other direction, which later expenses use up. Decided on 31 December 2026 |
| UPI IDs                      | Optional. Shown only to people who share a group with the owner now                                                                                                      |
| Notifications                | For the other person in a payment, and for everyone on an expense except whoever changed it. Current members only                                                        |
| Bill photos *                | Up to three per expense, for the group only. Deleted once every balance is zero, no payment is pending, and something was paid, added or voided since the photo          |
| Archiving *                  | Admins only, once everyone is settled. The group becomes read-only, and this can be undone. People can still leave                                                       |
| Expenses with former members | Can be edited if the former member's amounts stay the same. Can be voided only if that leaves their balance unchanged                                                    |
| Group type *                 | Saved: trip, home, couple, friends, family or other                                                                                                                      |

## Security model

- **Identity** comes from `auth.uid()`, never from an argument. A payment always has the caller on one side: as the sender of a new one, or as the recipient of one recorded as received.
- **Reads** go through RLS: people see only groups they are active in. Signed-out users can read nothing.
- **Writes** go through functions. Clients have no direct write access to any table except their own profile's name and avatar.
- **UPI IDs** often contain a phone number, so they are read one at a time through `get_upi_id`, never from the table.
- **Functions** that run with elevated rights fix their `search_path`, check the caller first, and are closed to signed-out users. Internal helpers cannot be called by clients at all. A test holds the complete list of callable functions.
- **Invitation tokens** carry 192 random bits and are stored as hashes. An unknown token reveals nothing about any group.
- **No service-role key** exists anywhere in the app.

## Notifications

A trigger on `activity_events` runs when a change is committed. It asks `get_push_messages` who should hear about it and in what words, and hands the messages to `pg_net`, which sends them to [Expo's push service](https://docs.expo.dev/push-notifications/sending-notifications/) afterwards. Whatever goes wrong there cannot delay or undo the payment or expense.

Each time it runs, it first reads Expo's earlier answers and forgets devices where the app was removed.

Expo, and Google or Apple after it, see the text of each notification: names, the group, amounts and expense descriptions. UPI IDs and notes are never included. See [the setup steps](PUSH_NOTIFICATIONS_SETUP.md).

## Transactions and concurrency

Each function call is one transaction: it either happens completely, with its activity event, or not at all.

Every change locks the group row first. Expenses and payments share that lock, so they do not wait for each other. Membership changes and archiving take it exclusively, so nobody can be charged between the check that they are settled and the moment they leave.

| Risk                                           | Protection                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| A lost response leads to a retry               | Request ID on creating groups, expenses and payments. The first result is returned |
| The same ID with different details             | Refused with `request_reused`                                                      |
| Two people edit one expense                    | The second save is refused with `edited_elsewhere`                                 |
| Confirm, reject and cancel at once             | One wins. The others get `payment_resolved`                                        |
| Several people use one link, or the last place | One wins. The others get `invite_used` or `group_full`                             |

Other changes are safe to repeat: leaving, removing, changing a role, archiving, revoking and answering a payment all succeed quietly if already done.

## Migrations

| File                                               | Contents                                                                    |
| -------------------------------------------------- | --------------------------------------------------------------------------- |
| `20261101000000_baseline.sql`                      | The schema as it was when migrations began. The live project already has it |
| `20261110023000`, `20261110024000`                 | Group creation                                                              |
| `20261225120000_phase_a_hardening.sql`             | Audit fixes                                                                 |
| `20261226090000_phase_b_foundations.sql`           | Columns, helpers, balances, activity feed                                   |
| `20261226091000_phase_b_groups_and_invites.sql`    | Groups, membership, invitations                                             |
| `20261226092000_phase_b_expenses_and_payments.sql` | Expenses and payments                                                       |
| `20261231090000_reusable_invites.sql`              | Invitations for several people, each account once                           |
| `20261231091000_bill_photos.sql`                   | Private storage bucket for bills, and who may add, see and delete them      |
| `20261231092000_received_payments.sql`             | Recording money received                                                    |
| `20261231093000_upi_ids.sql`                       | UPI IDs, and who may see them                                               |
| `20261231094000_push_notifications.sql`            | Devices, and sending notifications                                          |

Rules for changing the database:

1. Add a new migration. Never edit one that has been applied.
2. Run `npm run test:db`, which builds a database from every migration.
3. Run `npm run types:db` to regenerate the app's types from the migrations.
4. Get approval before applying anything to the live project.

The baseline must never run on the live project, where it is already recorded as applied. As a safeguard, it stops with an error if the tables already exist.
