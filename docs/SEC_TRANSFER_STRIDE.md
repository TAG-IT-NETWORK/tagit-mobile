# SEC — STRIDE Threat Model: Transfer / Custody Path (v2)

> Draft by Sage 2026-07-02, **red-teamed same day** (3 adversarial reviews: custody
> attack, Apple compliance, feasibility — all fixes incorporated; v1 claims that were
> refuted have been corrected, marked ⚠️REVISED).
> **Status: AWAITING HUMAN APPROVAL (Artem).** No wallet-signing code until approved.

## Scope — corrected on-chain mechanism (⚠️REVISED)
The ONE on-chain write in v1 is **`TAGITCore.transferAsset(tokenId, to)`** — NOT
`safeTransferFrom`. Verified against source AND deployed bytecode (2026-07-02):
- `_update()` override reverts `TransferDisabled()` for ALL external ERC-721
  transfers — `safeTransferFrom` by the owner would revert on-chain.
- `transferAsset` (PR #31) is the only sanctioned consumer-to-consumer path:
  **owner-gated** (`msg.sender == asset.owner`), **CLAIMED-state-only** (FLAGGED /
  non-CLAIMED tokens revert — lifecycle enforcement is CONTRACT-level, not client),
  zero/self-recipient reverts, CEI + ReentrancyGuard, emits `AssetResold` +
  `CustodyTransfer` + standard `Transfer` (so existing provenance keeps working
  with no backend change — verified in tagit-services assets.ts).
- Selector `0xfa62ee8d` confirmed present in the deployed implementation
  `0xa7f34fd5…a78d` behind proxy `0x3adC…D1d` on Base Sepolia (84532).
- Mobile ABI (`src/onchain/abis/TAGITCore.ts`) does NOT yet include
  `transferAsset`/`AssetResold` — must be added; `getAsset` field order
  (owner,timestamp,state,flags,…) is load-bearing for the state preflight — add a
  decode test against a known token.

## Assets to protect
1. **The private key** (embedded EOA, expo-secure-store) — compromise = total loss.
2. **The asset NFT** — a wrong/spoofed transfer is irreversible.
3. **User trust** — a consent screen that lies about what is signed is fatal.

## Honest security posture (⚠️REVISED — read before the table)
A React-Native EOA wallet has ONE JS runtime (Hermes): module privacy is
encapsulation-by-convention, **not** a security boundary. Same-process malicious code
(a compromised dependency) can bypass any JS-layer control, including everything
below except OS-enforced key access control. Therefore:
- **Against same-process malicious code** the real defenses are: frozen lockfile +
  CI, minimal dependency surface, and (the durable fix, post-v1) moving signing off
  the JS heap — native signer or the AA path where the owner key stays cold.
- **The confirmToken scheme (below) is a SELF-CONSISTENCY control**: it prevents
  accidental preview-vs-signed drift and TOCTOU bugs in first-party code. It is NOT
  claimed to stop an in-process attacker.
- **OS-enforced biometric key access is the only control that survives a hostile
  runtime** — an attacker who calls the key accessor still triggers the OS prompt.

## Signing-path architecture (proposed, revised)
```
TransferScreen — recipient entry: PASTE-first (QR optional, needs expo-camera +
  NSCameraUsageDescription; descope if schedule slips). Checksum = typo detection
  ONLY (a valid attacker address passes it — never claimed as a spoofing control).
   └─> buildTransfer(tokenId, to)                      [src/wallet/transfer.ts]
         ├─ calldata = encodeFunctionData(transferAsset(tokenId, to))
         ├─ PREFLIGHT (reads, advisory UX; the CONTRACT is the enforcement layer):
         │   chainId==84532 · getAsset(tokenId).owner==activeAddress ·
         │   state==CLAIMED · to∉{self,zero} · estimateGas simulation (a revert
         │   here surfaces TransferDisabled/InvalidState/NotAssetOwner pre-sign) ·
         │   balance covers gas
         └─> ConfirmScreen
               ├─ AUTHORITATIVE consent surface (derived from decodeFunctionData
               │   of the exact calldata): tokenId + FULL 40-char recipient
               │   (grouped, monospaced — NEVER shortenAddress; the app's 0x12…ab
               │   house style is banned on this screen: 4+4-hex vanity collisions
               │   are GPU-feasible) + target contract + chain + gas estimate
               ├─ ADVISORY context, visually labeled "metadata — not verified on
               │   this screen": asset name/image (they come from the backend
               │   keyed by tokenId and CANNOT be bound to calldata) (⚠️REVISED:
               │   v1 claimed the whole preview derived from calldata — false)
               ├─ first-time-recipient warning (address-poisoning mitigation)
               ├─ OS-level biometric: the key itself is stored with SecureStore
               │   requireAuthentication:true → Keychain access control (iOS) /
               │   BiometricPrompt+Keystore (Android) fires AT KEY RETRIEVAL
               │   (⚠️REVISED: v1's expo-local-authentication JS prompt alone is
               │   theater — a boolean any in-process attacker can patch)
               └─ issues single-use confirmToken binding the FULL canonical tx:
                   keccak(to_contract ‖ value ‖ data ‖ chainId ‖ nonce ‖ fees)
                   (⚠️REVISED: v1 bound only hash(data) — left tx.to/value/chain
                   unbound; no expiry — single-use only, a 60s timer stops no
                   attacker and punishes careful readers)
                     └─> signer.signAndSend(tx, confirmToken) [src/wallet/signer.ts]
                           ├─ DEFAULT-DENY: recomputes the canonical hash over the
                           │   exact object it signs; throws on mismatch/reuse/absence
                           ├─ the ONLY importer of the raw-key accessor
                           └─ broadcast → waitForTransactionReceipt(60s) →
                               "pending, check later" state → history entry
```
**Key-boundary refactor (required):** today `loadEmbeddedWallet()` returns
`{address, privateKey}` into the hook layer (useWallet). Split: public API returns
**address-only**; a signer-internal accessor returns the key and is import-fenced by
a CI grep-gate **on the accessor's import sites** (not the string "privateKey").

## STRIDE analysis (revised)
| Threat | Vector | Mitigation | Verified by |
|---|---|---|---|
| **S**poofing | Clipboard malware / QR swap substitutes recipient | FULL-address display + forced review + first-time-recipient warning; checksum catches typos only | Manual paste/QR swap test; UI review |
| | Vanity-address poisoning (matching 4+4 hex) | Never truncate on Confirm; poisoning warning if resembles a prior counterparty | Unit test: Confirm renders 40 chars |
| | Deep link opens Transfer with attacker-filled fields | No linking route to Transfer/Confirm; **CI route-audit fails the build** if one appears; Confirm-from-calldata is the backstop | CI assertion + route audit |
| **T**ampering | Preview-vs-signed drift (first-party bug/TOCTOU) | confirmToken binds full canonical tx hash; signer recomputes + default-denies | **Custody unit tests (the gate)** |
| | Backend lies about asset name/image for tokenId | Advisory-metadata labeling; authoritative surface is tokenId+recipient from calldata; estimateGas simulation surfaces on-chain reverts | UI copy review; simulation test |
| | Same-process malicious dependency | Frozen lockfile + CI; minimal new deps (expo-local-authentication, expo-camera only); OS biometric at key retrieval still fires; durable fix = off-heap signing (post-v1, AA path) | Lockfile diff review; dep count in PR |
| | RPC MITM / wrong chain | HTTPS RPC; EIP-155 chainId inside the signed tx; preflight asserts 84532 | Unit test on tx params |
| **R**epudiation | "I never sent that" | tx hash in local history (new store — in Transfer task DoD); `AssetResold` + `CustodyTransfer` + `Transfer` events on-chain; provenance timeline renders it (no backend change needed — verified) | E2E: provenance shows the transfer |
| **I**nfo disclosure | Key/payload in logs, errors, crash reports | Key confined to signer accessor; sanitized errors; no analytics SDKs; strip console in release (babel transform-remove-console — in task #11) | CI grep-gate; release-build log audit |
| | Screen capture of Confirm | FLAG_SECURE on Confirm (Android); iOS screenshot detection not attempted (accepted) | Manual check |
| | Backup exfiltration | iOS `WHEN_UNLOCKED_THIS_DEVICE_ONLY` + `requireAuthentication` (no iCloud sync); Android Keystore-bound, undecryptable off-device | Config review |
| **D**oS | RPC down / rate-limited | Retry with backoff on reads; failed broadcast never left the device — safe to retry | Error-path tests; airplane-mode manual |
| | Stuck pending | viem EIP-1559 estimation; 60s receipt timeout → non-blocking "pending" state | Manual slow-network test |
| **E**levation | Non-wallet code reaches the key | Address-only public API + accessor import-fence in CI; OS prompt fires even if bypassed | CI grep-gate |
| | Transfer of non-CLAIMED / non-owned / FLAGGED token | **CONTRACT-ENFORCED** (verified on deployed bytecode): `transferAsset` reverts unless owner + CLAIMED; `_update` blocks all direct ERC-721 transfers; client preflight is UX only | On-chain revert test vs deployed contract |
| | Approval-based drains | Zero `approve`/`setApprovalForAll` code paths in v1 | Code review; grep |

## Hard preconditions (blocking; = wallet-hardening task `3914…9087`, revised scope)
1. **Key-overwrite race fixed** (onboarding can destroy an existing key today).
2. **OS-enforced key access**: re-store the key with `requireAuthentication: true`
   (one-time migration of the existing item; device support detected via
   `SecureStore.canUseBiometricAuthentication()`). `NSFaceIDUsageDescription` is
   injected via expo-secure-store's own `faceIDPermission` plugin option — no
   extra native dependency (`expo-local-authentication` stays out of v1: OS-level
   gating comes from SecureStore itself, and a JS-layer prompt adds no security).
   Must be in app.json **before the first iOS dev build** for device verification.
3. `restore()` failure → retry path, never a create path that can overwrite.
4. Key-boundary refactor (address-only public API) + CI accessor grep-gate.
5. Mobile ABI: add `transferAsset` + `AssetResold`; decode-test `getAsset` field order.

## Explicitly forbidden in v1
Session signers / delegated signing · approvals · typed-data / arbitrary `signMessage` surface
(revised 2026-09-10: ONE scoped personal_sign path exists for owner actions — see the addendum) ·
transfer via deep link · mainnet config · truncated addresses on the Confirm screen.

## Residual risks (accepted for the July-31 TESTNET demo — revisit before real users)
1. **No key backup/export** — device loss = asset loss. Testnet-only acceptance;
   hard blocker before real assets (post-demo, ROADMAP C; AA email-recovery path).
1b. **Biometric re-enrollment invalidates the gated key** (iOS `biometryCurrentSet`,
   Android `invalidatedByBiometricEnrollment` — both hardcoded in expo-secure-store;
   no "biometryAny" option). Adding a fingerprint / re-enrolling Face ID kills the
   key; it then READS AS NULL while the ungated address survives. Detected and
   surfaced distinctly (`KeyInvalidatedError`, never "no wallet"). Same acceptance
   and same fix path as risk 1: backup/export or AA owner-rotation MUST land
   before real assets — explicitly BEFORE auth-gating runs on real users' keys.
1c. **Ungated-key populations**: legacy pre-hardening keys are NOT retroactively
   auth-gated (a silent launch-time migration prompts users without context and
   can lock out old binaries — rejected by review); devices without class-3
   biometrics, and users who cancel the creation prompt, also store ungated. On
   these, the import fence + module privacy are the only key-access layers.
   Dev/testnet population today; acceptable. Note: the gated-write path requires
   the NSFaceIDUsageDescription plist (expo-secure-store `faceIDPermission`) in
   the BUILT binary — this JS is coupled to a native rebuild, never OTA it onto
   older binaries.
2. Same-process malicious dependency can bypass all JS-layer controls (see posture);
   OS biometric at key retrieval is the surviving control. Durable fix post-v1.
3. Unlocked-phone attacker within a biometric session — standard mobile-wallet posture.
4. JS-heap key exposure during signing (strings can't be zeroized) — inherent to RN
   EOA wallets; minimized key-touch; AA migration reduces later.
5. RPC trusted for preflight reads (UX only — contract enforces; signed payload
   integrity independent of RPC).

## Verification gate (must pass before the Transfer task closes)
- [ ] Unit: signer default-denies without / with reused / with foreign confirmToken
- [ ] Unit: signer refuses when canonical-tx hash ≠ token hash (each field varied:
      to, value, data, chainId, nonce, fees)
- [ ] Unit: Confirm's authoritative fields derived from decoded calldata
      (property-based across random tokenId/address); full 40-char render asserted
- [ ] Unit: preflight rejects wrong chain, non-owner, zero/self, non-CLAIMED
- [ ] On-chain (Base Sepolia, deployed contract): happy-path `transferAsset` +
      revert tests (non-owner, FLAGGED via a staged token if available)
- [ ] Manual on-device: OS biometric fires at key retrieval for EVERY signature;
      airplane-mode; wrong-recipient; FLAG_SECURE on Confirm
- [ ] CI: accessor import-fence green; deep-link route-audit green
- [ ] E2E: provenance timeline shows the transfer after confirmation

## Approval
- [x] **APPROVED — Artem** (date: 2026-07-03, recorded in session + Notion task
      `3914…7fc2`)  /  [ ] CHANGES REQUESTED: ______________

---

## Addendum — owner-action message signing (2026-09-10)

Scope: the owner manages an asset from the app — flag (report lost/stolen),
list / delist (marketplace), recycle (24 h grace) and cancel-recycle — by
signing a short message; tagit-services verifies it and the relayer executes
the move. Nothing here moves funds or sends a transaction from the device.

```
OwnerActionsPanel (asset page) → OwnerActionScreen (params + "what happens")
   └─> useOwnerAction.run()                          [src/owner-actions/hooks.ts]
         ├─ message = ownerActionMessage(token, action, params, ts)   [src/owner-actions/message.ts]
         │     "TAG IT owner action\ntoken: <id>\naction: <a>\nparams-sha256: <hex|none>\nts: <ms>"
         │     (byte-for-byte parity with the server; golden vectors in __tests__)
         ├─ signOwnerActionMessage(owner, message, prompt)             [src/wallet/sign-message.ts]
         │     1. REFUSES any text that is not exactly the owner-action shape
         │        (isOwnerActionMessage) BEFORE the key is read — this path can
         │        never sign a permit, a login challenge or typed data;
         │     2. reads the key (OS biometric / passcode prompt = the consent gate);
         │     3. REFUSES if the key does not own the address the screen showed.
         └─ POST /api/v1/assets/:id/owner-actions {action, params, owner, signature, timestamp, source:"app"}
               server: signature ↔ message ↔ owner · ownerOf(token) == owner on-chain ·
               15-min window · (token, action, ts) unique · per-IP limiter → relayer executes
```

STRIDE deltas vs. the transfer model:
- **Spoofing** — a signature is only useful for one of the five actions on a token the key owns *at execution time*; the server re-reads `ownerOf`, so a stale signature from a previous owner is refused (403).
- **Tampering** — params are hashed inside the signed text; the server rebuilds the message from the submitted params, so any edit invalidates the signature (400).
- **Repudiation** — message + signature are stored per action server-side; executed moves carry a tx hash.
- **Replay** — 15-minute window + uniqueness on (token, action, ts) (400 / 409).
- **DoS** — 10 actions per minute per IP on the server; the screen ignores a second tap while signing.
- **Stolen unlocked phone** (residual) — the thief can flag / list / schedule a recycle. Recycle is the only terminal move and runs after a 24 h grace the owner can cancel from any device holding the wallet; a wrongful flag is resolved by the brand from the console; listing pays out only to the owner's wallet. No wallet backup/export yet — see ROADMAP.
- **Malicious screen inside the app** — cannot reuse the signer for other text (scope fence) nor for another address (key ↔ expected-signer check); both are unit-tested without touching the keystore.

Still forbidden: typed-data signing, arbitrary `signMessage`, session keys, approvals, deep-link-initiated actions.

---

## Addendum — owner actions signed by the email account (2026-12-26)

Scope: the same five owner actions, for an item held by the account that
belongs to the email a person signs in with (SEC-RESET-002 section 13, flow B,
approved 2026-12-26). That account's key is not on the phone: the sign-in
provider holds it and signs. Nothing is sent or transferred from the email
account, and no new server route exists: the server checks the signature and
the on-chain owner exactly as before.

```
OwnerActionsPanel → accountHolding(owner on-chain, phone address, email address)   [src/account/accounts.ts]
   └─> OwnerActionScreen (account in the route) → useOwnerAction.run()              [src/owner-actions/hooks.ts]
         └─ performOwnerAction: sign, then send; no send without a signature        [src/owner-actions/run.ts]
               └─ signOwnerActionMessage(owner, message, prompt, "email")           [src/wallet/sign-message.ts]
                     0. REFUSES any text that is not an owner-action message (both accounts, first)
                     1. one confirmation at a time: a second request is refused while one is open
                     2. the signed-in account must be the address the screen showed
                     3. TAGITCore.getAsset(token in the message).owner must be that account
                     4. still wanted: dropped if the person left the confirm screen (another tab counts)
                     5. phone unlock: Face ID, fingerprint or passcode                [src/wallet/unlock.ts]
                        no unlock, cancel, or no screen lock = no signature;
                        the prompt's words are built from the message, not taken from the screen
                     6. signWithEmailAccount(account, message)                       [src/account/signing.ts]
                           refuses other text again · asks the provider once, 60 s at most ·
                           the signature must recover to that account over that text
                           └─ provider.request({ method: "personal_sign", … })       [src/account/session.tsx]
```

STRIDE deltas vs. the phone key (the full table is SEC-RESET-002 section 13):
- **Spoofing / Elevation, unlocked phone in the wrong hands** — the phone asks to unlock before every email-account signature, and nothing is remembered between two signatures. Residual, accepted in the sign-off: this gate is checked by the app. It is not bound to the key, as it is for the key made on the phone.
- **Tampering, signing something else** — one door. The text check runs before either account signs, and again next to the provider call. The provider is asked in one file, once, with `personal_sign` only.
- **Tampering, one approval used for another action** — the phone shows one prompt at a time (on Android a second request would be answered by the first prompt), so the door lets one email-account confirmation be open at a time and builds the prompt's words from the text that is signed.
- **Tampering, wrong account** — the door compares the signed-in account with the on-chain owner of the item named in the text, and throws away any signature that does not recover to that account. The server checks both again.
- **Sign-out** — the signing handle leaves with the kept address, at once. A signature that arrives after a sign-out, or after another account signed in, is thrown away. A new sign-in that fails while a sign-out was still waiting leaves things as after Sign out.
- **Replay on another chain or host** — unchanged and still open for these five (finding J2): their message names no chain, contract or host. Every newer action does: see the next addendum.

Import rules (CI greps and `src/account/__tests__/fence.test.ts`, over every extension the bundler takes): only `src/account/session.tsx` imports the provider's kit and names a provider signing call; only `src/wallet/sign-message.ts` may call `signWithEmailAccount`; only `src/owner-actions/hooks.ts` may call the door; only `src/wallet/unlock.ts` imports the phone-unlock module. `src/wallet/embedded.ts`, `signer.ts` and `transfer.ts` are unchanged.

Still forbidden: Send or transfer from the email account, moving items between the two accounts, typed-data signing, any other sign-in method.

---

## Addendum — asking the brand to clear a report (2026-12-29)

Scope: SEC-RESET-002 section 11, flow B (approved 2026-12-26). The holder of a
REPORTED item asks the brand to clear the report. The request changes nothing:
the brand's staff decide, with their two approvals, and the item can only go
back to who holds it. Out of scope and rejected in that design: an owner
undoing a report alone.

```
OwnerActionsPanel (reported item, held by this person) → ClearRequestScreen (one of three reasons)
   ├─ tap: useVerify → checkTag, with this phone's value → clearTapOf               [src/owner-actions/clear-request.ts]
   │     only this item's own tag, code checked by the server, item still reported
   └─> useClearRequest.ask()                                                         [src/owner-actions/hooks.ts]
         └─ performClearRequest: sign, then send; no send without a tap and a signature
               ├─ clearRequestMessage(token, reason, ts), eight lines                [src/owner-actions/message.ts]
               │     token · action · params-sha256 · chain · contract · host · ts
               ├─ signOwnerActionMessage(owner, message, prompt, account)            the same one door, either account
               └─ POST /api/v1/assets/:id/owner-actions {…, picc, cmac, device}
                     server: signature ↔ this text ↔ owner · 15-min window · tag code ·
                     newest tap of that tag, this item, this phone, at most 10 min ago ·
                     shared limits · tag still bound to the item · FLAGGED on the registry and
                     held by the signer · no other open request
```

STRIDE deltas vs. the five owner actions:
- **Spoofing, a thief with the phone and the item** — can ask, cannot clear. The brand decides, and its staff are told to ask their own customer first when the report was of a theft. Residual, by design: the request itself proves only that somebody has the item, this phone and its unlock.
- **Tampering / replay elsewhere (findings G2, J2)** — closed for this action: the signed text names the chain, the registry and the server, and all three come from the build (`src/owner-actions/scope.ts`). The signer refuses the text for any other chain, registry, server or reason, and refuses this action in the shorter form. The five older actions keep the shorter text until released apps are gone.
- **Repudiation** — the server keeps each request and each decision; neither can be changed or deleted.
- **Information disclosure** — no free text and no contact detail: three fixed reasons. The app is told waiting, cleared, declined or closed, and never the staff's words. The tap and the answer are kept in memory only.
- **Denial of service** — one open request per item, limits per phone and per owner on the server; the hook sends one at a time.
- **Honest answers** — when no answer comes back the app says the request may or may not have been sent, never "nothing was sent". When the server does not say how the last request stands, nothing is offered. One exception: for an item its owner keeps private the public answer is empty, so the app offers the request and the server refuses a second one while the first is open.
