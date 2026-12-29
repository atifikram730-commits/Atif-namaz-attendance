# Secure Google Teacher and Parent Access Design

Status: design-only foundation on `safe/google-teacher-parent-access`.
This document does not change production Firebase configuration, Firestore rules, Hosting, or existing records.

## Settled product requirements

- Teachers sign in with Google; Google UID is the authorization identity.
- Parents do not need Gmail and do not use SMS OTP.
- Each child keeps the existing Attendance QR unchanged.
- Each child receives a separate Parent Access QR/link.
- A parent can access only the child (or explicitly linked siblings) authorized by the access grant.
- Parents can read permitted attendance and submit pending notices only. A teacher must approve a notice before it changes attendance.
- Teacher transfer requires approval by the current teacher; after acceptance, the former teacher loses access.
- Preserve mosque isolation, the 50-active-child limit, archival history, and 40-day notice expiry.

## Security architecture

### Teacher identity

1. Use Firebase Google provider sign-in.
2. Treat Firebase Auth UID as the stable teacher identity. Never authorize by a submitted email address.
3. Store teacher profile documents under UID and bind each profile to exactly one mosque.
4. Require verified Google sign-in and an active teacher profile for teacher reads/writes.
5. Transfer is a two-party process: current active teacher creates a pending invitation; the intended new teacher signs in and accepts; a transaction changes the active UID and profile mapping. The old UID must immediately fail all teacher rules.
6. Do not silently attach an existing phone-based teacher record to a Google account. Existing-record migration needs an explicit, verified ownership process and backward-compatible tests before rollout.

### Parent access without Gmail or SMS

A QR URL containing only a child ID is not authentication. Do not allow unauthenticated Firestore reads, and do not put guardian phone numbers or personal data in the URL.

1. Generate a cryptographically random, high-entropy, one-time parent redemption secret for each child access grant.
2. Store only a server-side SHA-256 digest of the secret, plus child/mosque scope, creation time, expiry, revocation state, and optional use limits. Never store or log the raw secret.
3. Parent opens the QR/link and signs in anonymously with Firebase Auth (no Gmail or SMS).
4. A callable HTTPS backend validates the one-time secret, expiry, revocation, Firebase Auth identity, and App Check where available. It atomically consumes/redeems the secret and mints a short-lived Firebase custom token with narrowly scoped parent claims (mosque ID, child ID, role, grant ID).
5. The app signs in with that custom token. Firestore rules authorize only the child and attendance documents named in the verified claims. Parent writes are limited to pending notices with strict field validation; parents cannot edit attendance, mosque settings, student details, or teacher profiles.
6. A separate grant/QR is created for each child. Sibling access requires a separate explicit grant for each sibling; no broad mosque query is permitted.
7. Teachers can revoke and reissue a grant. Expired or revoked grants must fail at redemption. Short-lived claims limit exposure after revocation; sensitive operations should also check the live grant state.

### Backend and billing constraint

The parent redemption/custom-token flow requires a trusted server component (for example, Firebase Cloud Functions or an equivalent secured backend). Firestore Security Rules cannot safely hash a bearer secret or mint Firebase custom tokens. Do not replace this with a client-side token comparison or public Firestore document lookup. Backend deployment may require enabling billing; this must be confirmed before promising a fully live no-OTP parent flow.

## Migration and data preservation

- No existing Firestore records are deleted, rewritten, or migrated by this design document.
- Keep the current Attendance QR format and scanner behavior unchanged.
- Introduce parent access as an additional credential, not a replacement for the attendance QR.
- Do not deploy changed rules until emulator tests cover both the new claims and every existing teacher/parent isolation guarantee.
- Do not merge to `main`, publish Hosting, or deploy Firebase rules/functions without explicit owner approval.

## Required automated test gates

### Teacher
- Google-authenticated active teacher can access only their mosque.
- Non-teacher Google user cannot access mosque data.
- Teacher A cannot access mosque B.
- Pending transfer does not grant access to the incoming teacher.
- After approved transfer, new teacher succeeds and former teacher fails.
- Email text alone never grants access.
- Existing records remain readable under the approved migration path.

### Parent
- No-auth and anonymous-without-redemption cannot read any child or attendance.
- Valid unexpired grant redeems once and grants only its child scope.
- Expired, revoked, malformed, reused, or wrong-scope grants fail.
- Parent cannot read mosque-wide collections, other children, teacher profiles, or another mosque.
- Parent can create only a strictly validated pending notice.
- Parent cannot approve/reject notices or write attendance.
- Teacher approval/rejection remains enforced.
- Notice expiry and grant revocation are tested.

### Data and regression
- 50-active-child cap remains enforced.
- Archive/restore preserves historical attendance.
- Existing Attendance QR remains byte-for-byte compatible.
- No guardian phone number or raw access secret is exposed in client-readable records or logs.

## Current implementation state

This is a design checkpoint, not an implementation claim. The current `main` branch still contains phone-OTP authentication for teachers and parents. The separate parent redemption backend and Google teacher migration are not yet implemented or deployed.
