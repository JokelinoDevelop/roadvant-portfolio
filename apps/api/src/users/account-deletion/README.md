# Account deletion

A person deletes their Roadvant account (`/account/deletion`), or a platform admin deletes it for them (`DELETE /users/:id`).

## What is erased and what stays

Roadvant controls account data, so deletion erases it: sign-in credentials, sessions, push tokens, memberships, pending invitations, phone number, profile picture files, notifications, notification preferences, terms acceptances, chat read markers and email codes.

Organizations control their business records (deliveries, requests, activity, messages, proof of delivery, documents, accessorials), and US brokers must keep them for three years (49 CFR 371.3). Those records keep the person's name as it was.

## The user row stays as a nameplate

The `users` row is not deleted. Erasure replaces the email with `deleted-<id>@deleted.invalid` (freeing the real address for a new account), clears the picture and phone, sets `deletedAt` and keeps only the name. About thirty columns across the delivery, tracking, proof, document, accessorial and chat tables reference `users.id` with `no action`; keeping the row lets every one of them, and every read that joins `users` for a name, keep working unchanged. The alternative, a name snapshot beside each reference with `set null`, touches every table and read path for no gain: the name is the one thing deletion keeps either way.

Because the row stays, it must never become usable again. Better Auth's session create hook in `auth.config.ts` refuses a session for any account with `deletionRequestedAt`, whatever the path (email code, Google, password, a reset link, impersonation), both while erasure is pending and afterwards. Erasure also deletes email codes for the old address and any token whose value is the user id (password reset links). Deleted accounts are left out of the admin user list, its counts and `GET`/`PATCH /users/:id`, and they never receive notifications.

Better Auth's own user deletion (`/delete-user`, `/admin/remove-user`) hard-deletes the row, which those foreign keys refuse and which would leave stored files behind, so both paths are disabled. Admins delete through `DELETE /users/:id`: never their own account, and admins only plain users (superadmins anyone).

## Flow

1. `GET /account/deletion` reports blockers and how many requests deleting will withdraw.
2. `POST /account/deletion/code` emails a six-digit code through the auth email queue and OTP template (`account-deletion` purpose), stored like Better Auth's OTPs in `verifications`. Five minutes, five wrong guesses.
3. `POST /account/deletion` with the code:
   - refuses (409) while the person owns an organization or carries a delivery they started;
   - uses the code up (each guess and the final use are conditional updates, so parallel guesses cannot share an attempt);
   - declines their open pending requests and withdraws accepted ones not yet started, each through the delivery's own locked command, which writes the activity and tells the broker. These cannot share a transaction with the next step (`withLockedDelivery` must be the outer boundary);
   - in one transaction: locks the account's row the way delivery commands lock a driver, and its memberships; sets `deletionRequestedAt`; re-runs every check (owner, delivery in progress, requests still open); then deletes sessions, credentials, memberships and pending invitations. A delivery command for that driver either finished before the lock (and the re-check refuses) or runs after it and is refused by `withLockedDelivery`, which rejects a deleting driver. A refusal here leaves the requests already withdrawn and the code used; the person asks for a new code and tries again;
   - queues erasure.
4. The `account-deletion` worker deletes the person's profile picture objects, then erases the rest in one transaction (`AccountDeletionService.eraseAccountData`). It is idempotent.
5. `AccountDeletionReconciler` requeues every account with `deletionRequestedAt` and no `deletedAt` at startup and every five minutes, so interrupted deletions always finish.

Logs carry user and request ids only.
