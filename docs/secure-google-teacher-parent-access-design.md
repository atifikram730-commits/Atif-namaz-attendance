# Secure Google Teacher and Parent Access Design

Status: design-only foundation on `safe/google-teacher-parent-access`.
This document does not change production Firebase configuration, Firestore rules, Hosting, or existing records.

## Settled product requirements

- Teachers sign in with Google; Google UID is the authorization identity.
- Teachers use Google Sign-In; parents use their own verified phone OTP. Parent OTP is separate from teacher login.
- Each child keeps the existing Attendance QR unchanged.
- Each child has a separate Parent Access QR token in the existing `ATIF-CHILD:<mosqueId>:<childId>` format.
- The parent must first verify the phone number that the teacher recorded for that child; the QR alone never grants access.
- A parent can link multiple siblings only by scanning each child's separate QR, and only where the same verified phone is listed as a guardian.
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

### Parent access with verified phone OTP and a per-child QR

The QR is a child locator, not a credential. Do not allow unauthenticated Firestore reads, and never put guardian phone numbers or child personal data in the QR.

1. Teacher records up to two distinct guardian phone numbers on the child record.
2. Parent opens the app, verifies their own phone by Firebase OTP, and activates the limited parent session.
3. Parent scans or enters the child's existing `ATIF-CHILD:<mosqueId>:<childId>` QR token.
4. Firestore rules check that the verified phone claim is present in that exact child's `guardianPhones` list before allowing the child or that child's attendance to be read.
5. A sibling is linked separately by scanning that sibling's own QR. The same verified number must be listed on each child's record.
6. Parent can submit only a pending notice for a linked child. The teacher alone can approve/reject it; approval is the only action that may create the corresponding attendance record.
7. QR alone, an unverified phone, a different guardian number, a different child, or another mosque must not grant access.

This flow uses the existing Firebase Phone Auth provider and Firestore Rules. Do not introduce a custom-token backend or paid Cloud Functions for this parent flow. If Firebase's free SMS quota is exhausted, the sign-in may be temporarily unavailable; do not bypass verification.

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
- No-auth or unverified parent cannot read any child or attendance.
- Verified guardian phone can read only a child whose guardianPhones list contains that exact verified number.
- A different number, unrelated child, or another mosque fails.
- One verified guardian can link multiple siblings only through each child's separate QR.
- QR alone never grants access; malformed or unknown QR fails.
- Parent cannot read mosque-wide collections, teacher profiles, or unrelated child records.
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

This is a design checkpoint, not an implementation claim. The safe branch still needs Google teacher login/rules integration and end-to-end browser verification. Parent phone OTP + per-child QR remains the intended no-new-billing design. Nothing is deployed to `main`.
