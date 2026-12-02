# Security Specification — REHAN GMR AUTO SENSI

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every undefined Firestore path is strictly denied (`allow read, write: if false`).
2. **Public Catalog Read, Admin-Only Write**: `devicePresets` is a public reference catalog of device sensitivity presets (containing zero PII). Any user may `get` or `list` presets, while only a verified Admin (`isAdmin()`) may `create`, `update`, or `delete`.
3. **Strict Schema & Range Validation**: Every `DevicePreset` document must contain only allowed keys, exact numeric types within bounded ranges (`0..200` for sensitivities, `200..1440` for DPI, `10..100` for fireButton), valid RAM enum, bounded strings, and server-verified timestamps (`request.time`).
4. **Immutable Creation Metadata**: `createdAt` cannot be modified during updates. `updatedBy` must always match `request.auth.uid`.
5. **Admin Allowlist Protection**: `/admins/{adminUid}` cannot be self-assigned by arbitrary users. Only an existing verified Admin (or the bootstrapped verified owner email) can read or manage admin records, and a signed-in user may only `get` their own `/admins/$(request.auth.uid)` record to verify access without leaking any other admin UIDs.
6. **Premium QR Payment & Manual Approval Invariants**: Users can only create `/premiumPayments/utr_{UTR}` with `status == 'pending'`, `uid == request.auth.uid`, and `upiId == '9657828565@fam'`. Users cannot self-approve payments or write `/premiumUsers/{userId}`. Only verified Admins can transition a `pending` payment to `approved` or `rejected` (terminal state lock blocks duplicate approvals), and approving atomically creates `/premiumUsers/{uid}` in the same transaction.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Anonymous/unauthenticated `create` on `/devicePresets/realme-c75-8gb`.
2. **Non-Admin Authenticated Create**: Signed-in standard user (non-admin email, not in `/admins`) attempting `create` on `/devicePresets/test-device`.
3. **Unverified Admin Email Spoof**: Signed-in user with `email_verified: false` attempting `create` or `update` on `/devicePresets`.
4. **Privilege Escalation (Self-Admin)**: Standard user attempting `create` on `/admins/{theirUid}` with `{ uid: theirUid, role: "admin" }`.
5. **Shadow Field Injection**: Admin attempting `create` on `/devicePresets` with an unexpected extra key `{ ..., isOfficial: true }`.
6. **Out-of-Range Sensitivity**: Admin attempting `create` with `general: 999` (exceeds 200) or `redDot: -1`.
7. **Invalid DPI / Fire Button**: Admin attempting `create` with `dpi: 50` (below 200) or `fireButton: 150` (exceeds 100).
8. **Invalid RAM Enum**: Admin attempting `create` with `ram: "32GB"` (not in allowlist).
9. **Client-Forged Timestamp**: Admin attempting `create` with backdated `createdAt` instead of `request.time`.
10. **Immutable `createdAt` Tampering**: Admin attempting `update` modifying `createdAt`.
11. **Self-Approved Premium Spoof**: Standard user attempting `create` on `/premiumPayments/utr_123456` with `status: "approved"` or `create` on `/premiumUsers/{theirUid}`.
12. **Duplicate Payment Approval / State Reversal**: Admin attempting `update` on an already `approved` or `rejected` `/premiumPayments/{paymentId}` record, or ID poisoning with oversized strings.
