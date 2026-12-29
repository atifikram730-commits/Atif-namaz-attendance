# Google Sign-In migration: Firestore identity and guardian-link design

Status: design checkpoint only. This document does not activate Google sign-in, change deployed rules, or migrate existing records.

## 1. Authentication contract

- Use Firebase Google provider for both teacher and parent sessions.
- Accept a Google identity only when Firebase ID token has a non-empty email and `email_verified == true`.
- Use Firebase Auth UID as the authorization key. Never authorize from a client-supplied email, display name, or localStorage value.
- A signed-in Google account has no role by default. Teacher and guardian permissions come only from Firestore relationships.
- Keep teacher and parent role selection explicit in the UI; do not infer teacher role merely because a user has signed in.

## 2. Teacher identity and mosque ownership

- `teacherProfiles/{uid}` stores only `mosqueId`, `email`, and server timestamp.
- `mosques/{mosqueId}.activeTeacherUid` is the sole current-teacher authority.
- Creating a mosque and its first teacher profile must be one atomic batch, with Rules checking the profile via `getAfter()`.
- Teacher profile email must equal the verified email claim, but UID remains the authorization key.
- A former teacher may read their own minimal profile, but cannot read or change the mosque after `activeTeacherUid` changes.

## 3. Guardian invitation and QR linking

Do not convert the existing static child QR directly into a parent access credential. A child ID or static QR is not proof of guardian identity.

Proposed safe flow:
1. Active teacher enters a guardian's Google email address in the child's guardian-management screen.
2. Teacher creates a high-entropy, unguessable invitation ID in a private invite document. The invitation binds exactly one mosque, child, email, and expiry; it is not a child ID.
3. The QR shown to that guardian contains only the opaque invitation ID.
4. Parent signs in with Google. Rules require a verified Firebase email claim matching the invitation email.
5. Parent claims the invitation atomically; the resulting guardian relationship is keyed by UID, not email.
6. Parent may claim separate invitations for siblings. Each child has at most two guardian invitation slots.
7. Guardian relationship documents are stored separately from child profile documents so another parent cannot read guardian email addresses or UID lists from the child document.
8. A claimed invitation cannot be replayed, and an invitation can be revoked by the active teacher.

The two guardian slots must be reserved atomically by the teacher when issuing invitations. Firestore Rules must prevent a third invitation and prevent two concurrent claims from exceeding the per-child limit. If this cannot be proven with Rules and emulator tests, do not ship the QR claim flow.

## 4. Parent permissions

- Parent can read only the child document and attendance records for which a UID-keyed guardian relationship exists.
- Parent cannot read the mosque document, other children, guardian lists, or unrelated messages.
- Parent can create a pending notice only for a linked child; parent cannot edit attendance or approve a notice.
- Active teacher alone can confirm/reject a notice. Notice payload remains immutable after submission except review fields.
- Message expiry is a data-retention task, not an authorization rule. Do not rely on client-side expiry as a security boundary.

## 5. Teacher transfer

- Active teacher creates a transfer invitation bound to a verified Google email and a random invitation ID.
- New teacher must sign in with a verified Google email matching the invitation.
- Acceptance atomically changes `activeTeacherUid`, clears the invitation, and creates the new teacher profile.
- Old teacher loses access immediately because all teacher Rules compare UID to `activeTeacherUid`.
- Do not transfer ownership based on a typed UID, email alone, or an unguessable mosque ID.

## 6. Legacy data and migration

- Do not delete or rewrite current `guardianPhones`, teacher profiles, mosque documents, children, attendance, messages, or localStorage records during this migration.
- Existing phone-based relationships cannot safely be guessed into Google identities. Each guardian must verify their own Google account through a teacher-issued email invitation.
- Keep old phone-based data readable only through the existing rules until a deliberate, backed-up migration is approved.
- No Firestore Rules publication or production login switch until migration tests pass.

## 7. Required emulator tests

- Reject unauthenticated users, unverified Google emails, and tokens with no email.
- Teacher can access only their active mosque; another teacher and a former teacher cannot.
- Teacher profile creation and mosque creation must be atomic; no profile hijacking.
- Parent can claim only an invitation matching their verified email.
- Reject wrong-email claims, expired invitations, revoked invitations, replay, arbitrary child IDs, and invitation enumeration.
- Prove no more than two guardian slots can be issued or claimed, including concurrent attempts.
- One guardian can access multiple invited siblings; cannot access unrelated children or attendance.
- Parent cannot write attendance, approve notices, read mosque documents, or see another guardian's private email/UID.
- Parent notices remain pending and immutable; only active teacher can review.
- Transfer is atomic; old teacher immediately loses all access; new teacher receives existing mosque data.
- Legacy phone-only records remain unchanged and inaccessible to unrelated Google accounts.

## 8. Release gate

This is a design-only checkpoint. The existing application code and Firestore Rules still use phone-number identity in several places. Google provider initialization alone is not a working migration. Do not enable the Google login buttons, remove OTP UI, deploy Rules, or merge to `main` until all relevant app code and Rules use the same UID/invitation model and the complete emulator suite passes.
