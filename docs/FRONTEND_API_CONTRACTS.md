# Frontend API contracts

Every function a screen needs. Import from `@/services/...`. Screens and hooks should never query Supabase themselves.

- All functions are async and need a signed-in user.
- Amounts are integers in **paise**. Show them with `formatPaise`; read typed rupees with `rupeesToPaise`, which takes a string such as `"1250.50"` without commas or symbols. Both are in `@chillar/core`.
- IDs are UUID strings and times are ISO strings.
- A positive balance means the person is owed money.

## Errors

Every service function throws `ServiceError` from `@/services/errors`. `message` can be shown to the user as it is.

| `kind`           | What to do                                     |
| ---------------- | ---------------------------------------------- |
| `authentication` | Send the user to sign in                       |
| `permission`     | Explain. Trying again will not help            |
| `not_found`      | Go back or refresh the list                    |
| `conflict`       | Explain using `message`, then reload           |
| `invalid_data`   | Show `error.fields` next to the inputs         |
| `network`        | Offer "Try again" with the **same** request ID |
| `unexpected`     | Offer "Try again"                              |

`reason` names the exact cause when a screen needs to react to it:

| `reason`                                                              | `kind`         | When                                                   |
| --------------------------------------------------------------------- | -------------- | ------------------------------------------------------ |
| `not_member`, `not_admin`, `not_expense_manager`, `not_payment_party` | `permission`   | The user may not do this                               |
| `group_archived`                                                      | `conflict`     | The group is read-only                                 |
| `unsettled_balance`, `pending_payments`                               | `conflict`     | Leaving, removing or archiving too early               |
| `last_admin`                                                          | `conflict`     | Demoting the only admin                                |
| `group_full`                                                          | `conflict`     | 20 active members                                      |
| `member_not_found`                                                    | `not_found`    | The person is no longer active                         |
| `participant_not_member`, `recipient_not_member`                      | `invalid_data` | Someone chosen has left, or was never a member         |
| `former_member`                                                       | `conflict`     | The change would alter the balance of someone who left |
| `edited_elsewhere`                                                    | `conflict`     | Someone saved the expense after this form was filled   |
| `already_voided`                                                      | `conflict`     | Editing a voided expense                               |
| `payment_resolved`                                                    | `conflict`     | The payment was already answered or cancelled          |
| `request_reused`                                                      | `conflict`     | An earlier attempt was saved with other details        |
| `invite_invalid`                                                      | `not_found`    | Unknown or malformed link                              |
| `invite_used`, `invite_revoked`, `invite_expired`                     | `conflict`     | A new link is needed                                   |
| `invite_removed_member`                                               | `permission`   | Removed people need a newer invitation                 |

## Request IDs

Creating a group, expense or payment needs a `clientRequestId`. Make one when the form opens and keep it until the form closes, so a retry can never save twice:

```ts
const [clientRequestId] = useState(newRequestId); // from "@/services/request-id"
```

If the user changes the form after a lost response, sending the same ID is refused with `request_reused`. `retryableSubmission` handles this for groups and expenses: it repeats the first attempt, then saves the changes to that record. A payment can't be changed once recorded, so Settle Up locks its fields until a retry gets an answer. Use `useSubmission` in new forms.

## Paging

Paged functions take `{ cursor?, limit? }` and return `{ items, nextCursor }`. Leave `cursor` out for the newest items, then pass `nextCursor` back until it is `null`. `limit` is 1-100, and 20 by default.

## Auth and profile

`useAuth()` from `@/auth/AuthProvider` gives `session`, `user`, `isLoading`, `isSigningIn`, `errorMessage`, `signInWithGoogle()`, `signOut()` and `clearError()`. Google is the only sign-in method.

- When a session ends, `session` becomes `null` and `AuthGate` shows the sign-in screen.
- Signing out affects this device only and works offline.
- No user data is cached outside mounted screens, so there is nothing else to clear. If a cache is added, key it by user ID.

`@/services/profiles/profile.service`

| Function                                 | Returns                                                               |
| ---------------------------------------- | --------------------------------------------------------------------- |
| `fetchMyProfile()`                       | `Profile { id, name, avatarUrl, createdAt }`                          |
| `updateMyProfile({ name?, avatarUrl? })` | `Profile`. `avatarUrl: null` removes the picture                      |
| `validateProfileInput(input)`            | Messages by field: `name`, `avatarUrl`                                |
| `fetchProfileNames(userIds)`             | `Map` of names by user ID, for people who share a group with the user |

The avatar starts as the Google picture. Uploading a picture is not supported yet.

## Groups

`@/services/groups/group.service` and `group.mutations`

| Function                                                     | Who     | Returns                            |
| ------------------------------------------------------------ | ------- | ---------------------------------- |
| `fetchGroupSummaries({ includeArchived? })`                  | Anyone  | `GroupSummary[]`, newest first     |
| `fetchGroup(groupId)`                                        | Members | `Group`, or `null`                 |
| `createGroup({ name, description?, type, clientRequestId })` | Anyone  | `{ groupId }`                      |
| `updateGroup({ groupId, name, description?, type })`         | Admins  | Nothing. Replaces all three fields |
| `archiveGroup(groupId)`, `unarchiveGroup(groupId)`           | Admins  | Nothing                            |

```ts
GroupSummary {
  group: { id, name, description, type, createdAt, archivedAt }
  role: "admin" | "member"
  memberCount: number
  balance: number            // the signed-in user's own
  paymentsToConfirm: number  // for a badge
  lastActivityAt: string | null
}
```

`GROUP_TYPES` lists the types. `validateGroupInput(input)` returns messages for `name` (1-60 characters), `description` (up to 200) and `type`.

## Members

`@/services/groups/membership.service`

| Function                                         | Who     | Notes                                                                        |
| ------------------------------------------------ | ------- | ---------------------------------------------------------------------------- |
| `fetchGroupMembers(groupId, { includeFormer? })` | Members | `GroupMember[]`: `userId`, `name`, `avatarUrl`, `role`, `status`, `joinedAt` |
| `leaveGroup(groupId)`                            | Members | Go to the group list afterwards. The group is no longer readable             |
| `removeGroupMember(groupId, userId)`             | Admins  | Not for yourself; use `leaveGroup`                                           |
| `setGroupMemberRole(groupId, userId, role)`      | Admins  | To hand over a group, promote the other person first                         |

Load members with `includeFormer: true` wherever old expenses or payments show names.

## Invitations

`@/services/groups/invite.service`

| Function                                          | Who                  | Returns                                                                               |
| ------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------- |
| `createGroupInvite(groupId, { expiresInHours? })` | Admins               | `{ id, link, expiresAt }`. 1-720 hours, 168 by default                                |
| `fetchGroupInvites(groupId)`                      | Admins               | `GroupInvite[]` with `status`: `open`, `used`, `revoked` or `expired`. The newest 100 |
| `revokeGroupInvite(inviteId)`                     | Admins               | Nothing                                                                               |
| `fetchInvitePreview(linkOrToken)`                 | Anyone with the link | Group name, type, member count, who invited, `isMember`                               |
| `acceptGroupInvite(linkOrToken)`                  | Anyone with the link | `{ groupId }`                                                                         |
| `parseInviteToken(text)`                          |                      | The token in a link, QR code or pasted text, or `null`                                |

- **Each link lets one person in.** Inviting three people takes three links or QR codes.
- **The link is available only once**, in the result of `createGroupInvite`. If it is lost, revoke it and create another.
- For a QR code, encode `link` as it is.
- If `isMember` is true, open the group with `groupId` instead of offering to join.

Links look like `chillar://join/<token>`. Two things still need doing in the app: a `join/[token]` route, and keeping the link through sign-in, because `AuthGate` currently sends a new user to Home. Many chat apps do not make `chillar://` links tappable. That needs a web domain (see the completion report).

## Expenses

`@/services/expenses/expense.repository` and `expense.mutations`

| Function                                                         | Who             | Returns                                                    |
| ---------------------------------------------------------------- | --------------- | ---------------------------------------------------------- |
| `fetchExpensePage(groupId, { includeVoided?, cursor?, limit? })` | Members         | A page of `ExpenseReadModel`. Also takes several group IDs |
| `fetchExpense(expenseId)`                                        | Members         | `ExpenseReadModel`, or `null`. Includes voided ones        |
| `fetchGroupExpenses(groupId, { includeVoided? })`                | Members         | All of them. Prefer pages                                  |
| `createExpense(input)`                                           | Members         | The saved expense                                          |
| `updateExpense(input)`                                           | Creator, admins | The saved expense                                          |
| `voidExpense(expenseId)`                                         | Creator, admins | Nothing                                                    |

```ts
await createExpense({
  groupId,
  clientRequestId,
  description: "Dinner",
  amountPaise: 160_000,
  payers: [
    { userId: bob, amount: 30_000 },
    { userId: charlie, amount: 130_000 },
  ],
  split: { type: "equal", participants: [{ userId: alice }, { userId: bob }] },
  notes: null,
});
```

The four kinds of `split`:

| `type`       | Each participant                                        |
| ------------ | ------------------------------------------------------- |
| `equal`      | `{ userId }`                                            |
| `exact`      | `{ userId, amount }` in paise                           |
| `percentage` | `{ userId, percentage: "33.33" }`, at most two decimals |
| `shares`     | `{ userId, shares: 2 }`, whole numbers from 1           |

- **Preview:** `calculateSplit(amountPaise, split)` from `@chillar/core` gives the exact amounts that will be saved. It throws while the input is incomplete.
- **Validation:** `validateExpenseInput(input)` returns messages for `description`, `amount`, `payers`, `split` and `notes`.
- **Payers and participants are separate.** Someone can pay without sharing, or share without paying.
- **Editing:** fill the form from the expense, including `expense.split`, and pass `expectedUpdatedAt: expense.updatedAt` unchanged. Do not convert it to a `Date`, which would lose precision.
- **On `edited_elsewhere`,** load the expense again and let the user redo their change.

In `ExpenseReadModel`, `core.payers`, `core.splits` and `core.totalAmount` hold the amounts, and `core.status` is `active` or `voided`. `expenseImpactForUser(expense, userId)` gives the effect on one person's balance.

## Balances

`@/services/balances/balance.service`

| Function                      | Returns                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------- |
| `fetchGroupBalances(groupId)` | `{ balances: [{ userId, balance }], debts: [{ fromUserId, toUserId, amount }] }` |

`balances` covers everyone who was ever in the group. `debts` are suggestions for settling up, the same for everyone. Use one to pre-fill Settle Up.

`fetchDashboard(userId)` in `features/dashboard/services` gives `balance`, `owe`, `owed`, `groups` and five recent `activities`. "You owe" adds up the groups where the user's balance is negative, and "you're owed" those where it is positive. Debts in both directions within one group cancel out.

## Payments

`@/services/settlements/settlement.service` and `payment.repository`

| Function                                                                                | Who                                    | Returns                                             |
| --------------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------------- |
| `recordSettlement({ groupId, toUserId, amountPaise, clientRequestId, method?, note? })` | Members; the user is always the sender | The pending payment                                 |
| `confirmSettlement(paymentId)`, `rejectSettlement(paymentId)`                           | Recipient                              | The payment                                         |
| `cancelSettlement(paymentId)`                                                           | Sender, while pending                  | The payment                                         |
| `fetchPaymentPage(groupId, { status?, cursor?, limit? })`                               | Members                                | A page of payments                                  |
| `fetchPayment(paymentId)`                                                               | Members                                | The payment, or `null`                              |
| `fetchPendingPayments()`                                                                | Anyone                                 | `{ toConfirm, waiting }` for all groups, with names |

- `method` is `upi`, `cash`, `bank` or `other`.
- `validateSettlementInput(input)` returns messages for `amount`, `method` and `note`.
- Paying more than is owed is allowed. A warning would be helpful, but do not block it.
- Say "recorded" or "waiting for confirmation". Never say that Chillar sent or verified money.
- Payments use database field names, such as `amount_paise`, `from_user_id` and `created_at`.

## Activity

`@/services/activity/activity.service`

`fetchActivity({ groupId?, cursor?, limit? })` returns a page of `ActivityEvent` for one group, or for all the user's groups when `groupId` is left out.

```ts
ActivityEvent {
  id, type, groupId, groupName, entityId, createdAt
  actor: { id, name, avatarUrl } | null   // who did it
  subject: { id, name } | null            // the member, or the other person in a payment
  amountPaise, description                // as they were at the time
  role, automatic                         // role changes only
}
```

Types: `group_created`, `group_archived`, `group_unarchived`, `member_joined`, `member_left`, `member_removed`, `member_role_changed`, `expense_created`, `expense_updated`, `expense_voided`, `payment_recorded`, `payment_confirmed`, `payment_rejected`, `payment_cancelled`.

Handle unknown types with a neutral text, because more may be added.

## Screens

| Screen               | Reads                                                                       | Writes                                                        | Look out for                                                               |
| -------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Home                 | `fetchDashboard`, `fetchPendingPayments`                                    |                                                               |                                                                            |
| Groups               | `fetchGroupSummaries`                                                       |                                                               | `includeArchived` for an archive section                                   |
| Create Group         |                                                                             | `createGroup`                                                 |                                                                            |
| Join Group           | `fetchInvitePreview`                                                        | `acceptGroupInvite`                                           | All `invite_*` reasons, `group_full`, `group_archived`                     |
| Group Detail         | `fetchGroup`, `fetchGroupMembers`, `fetchGroupBalances`, `fetchExpensePage` | `updateGroup`, `archiveGroup`, `unarchiveGroup`, `leaveGroup` | A `null` group; hide write actions when `archivedAt` is set                |
| Group Members        | `fetchGroupMembers`, `fetchGroupBalances`                                   | `removeGroupMember`, `setGroupMemberRole`                     | `unsettled_balance`, `pending_payments`, `last_admin`                      |
| Invite Members       | `fetchGroupInvites`                                                         | `createGroupInvite`, `revokeGroupInvite`                      | Admins only; the link is shown once                                        |
| Add Expense          | `fetchGroupMembers`                                                         | `createExpense`                                               | `participant_not_member`                                                   |
| Expense Detail       | `fetchExpense`, `fetchGroupMembers` with `includeFormer`                    | `voidExpense`                                                 | `former_member`                                                            |
| Edit Expense         | `fetchExpense`, `fetchGroupMembers` with `includeFormer`                    | `updateExpense`                                               | `edited_elsewhere`, `former_member`. Former members' amounts cannot change |
| Group Balances       | `fetchGroupBalances`, `fetchGroupMembers` with `includeFormer`              |                                                               |                                                                            |
| Settle Up            | `fetchGroupBalances`, `fetchGroupMembers`                                   | `recordSettlement`                                            | `recipient_not_member`                                                     |
| Payment Confirmation | `fetchPayment` or `fetchPendingPayments`                                    | `confirmSettlement`, `rejectSettlement`, `cancelSettlement`   | `payment_resolved`                                                         |
| Payment History      | `fetchPaymentPage`, `fetchGroupMembers` with `includeFormer`                |                                                               |                                                                            |
| Activity             | `fetchActivity`                                                             |                                                               |                                                                            |
| Profile              | `fetchMyProfile`                                                            | `updateMyProfile`, `signOut`                                  |                                                                            |

## Loading and refreshing

`useFocusedResource(key, load, fallbackError)` loads when a screen gains focus, gives `isLoading` and `isRefreshing`, and ignores late responses. Include the user ID in `key`. When a reload fails, `error` is set and `data` stays, so show both; `data` is hidden only if the user has lost access to it. Show errors with `ErrorNotice`, which offers "Sign in again" after an expired session and "Retry" otherwise. Request independent reads together with `Promise.all`.

Nothing updates live, so reload after a change:

| After                                       | Reload                                                           |
| ------------------------------------------- | ---------------------------------------------------------------- |
| Creating, editing or voiding an expense     | Balances, expense list, group summaries, activity                |
| Recording or cancelling a payment           | Pending payments, payment list, activity. Balances do not change |
| Confirming a payment                        | The same, plus balances and group summaries                      |
| Joining, leaving, removing, changing a role | Members, group summaries, activity                               |
| Editing or archiving a group                | Group, group summaries                                           |
| Changing the profile                        | Anything showing the user's name                                 |

Screens reached by navigating back reload by themselves. Call `refresh()` only for the screen that stays open.
