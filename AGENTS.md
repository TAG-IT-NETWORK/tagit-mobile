# Mobile review guidance

This is a public Expo app. Follow `CLAUDE.md` for product constraints and
`docs/SEC_TRANSFER_STRIDE.md` for the custody model. Use synthetic tags and
mock signers in tests. Keep credentials, customer data and sensitive findings
out of issues, PRs, logs and artifacts. Use the private route in `SECURITY.md`.

## Code Review Rules

- Keep signing keys and secure storage inside `src/wallet/`. Check that canceling
  authentication or confirmation prevents signing and relay submission.
- Treat NFC reads and incoming links as untrusted. Require an allowed origin,
  validated inputs and server verification before showing a verified result.
  A tap alone must never authorize an owner action.
- Check Expo and React Native compatibility before dependency changes. Escalate
  changes to custody, transfers or tag binding for explicit human approval.
  Never deploy, sign a real request or merge during review.

## Validation

Use Node 20 and pnpm 10. From the repository root, run
`pnpm install --ignore-workspace --frozen-lockfile`, `pnpm exec tsc --noEmit`
and `pnpm exec jest --silent`. Preserve the custody import fence in
`.github/workflows/ci.yml`. Report checks that could not run.
