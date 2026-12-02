# Traxettle Documentation

All project documentation is organized under this directory.

## Structure

```
docs/
├── app/                 — What the app does
│   ├── Functional.md                — every feature, with its status
│   └── DEVELOPER_OPTIONS_TESTING.md
├── deployment/          — Deploying the API and web (Cloud Run), Play Store, App Store
│   ├── RELEASE_1.2.2_CHECKLIST.md   — release 1.2.2 (Expo 58, iOS 27 SDK, PIN-screen fix) and switching on the free trial
│   ├── RELEASE_1.1.0_CHECKLIST.md   — release 1.1.0, from testing to the free trial
│   ├── RELEASE_MONEY_POOLING.md     — the money-pooling release (Phases 1–3), in order
│   ├── DEPLOYMENT_RUNBOOK.md
│   ├── DEPLOYMENT_CHANNELS.md
│   ├── FIRST_RELEASE_CHECKLIST.md
│   └── APP_REVIEW_RESPONSE.md       — App Review notes and replies
├── runbook/             — Running and testing the app
│   ├── COMMAND_REFERENCE.md         — every command: simulators, Xcode, Android, run modes, builds, deploys
│   ├── XCODE_27_AND_MACOS_27.md     — working with Xcode 27, and moving a Mac to macOS 27
│   ├── LOCAL_DEVELOPMENT.md
│   ├── REGRESSION_SUITE.md          — the automated suite (unit, API, Playwright, Maestro) and CI
│   ├── MONEY_POOLING_TESTING.md
│   ├── MONEY_POOLING_PHASE1_E2E.md  — hand-test plans, one per phase
│   ├── MONEY_POOLING_PHASE2_E2E.md
│   ├── MONEY_POOLING_PHASE3_E2E.md
│   ├── IOS_SUBSCRIPTIONS_SETUP.md
│   └── SIGN_IN_WITH_APPLE_SETUP.md
└── utility/             — Reference docs for integrations and features
    ├── DESIGN_DOCUMENT.md
    ├── MONEY_POOLING_DESIGN.md
    ├── MONEY_POOLING_PHASE2_PLAN.md
    ├── MONEY_POOLING_PHASE3_PROPOSAL.md
    ├── TIER_ENTITLEMENT_ENV_MATRIX.md
    ├── TIER_SWITCH_TESTING_GUIDE.md
    ├── PRO_FREE_IMPLEMENTATION_CHECKLIST.md
    ├── REVENUECAT_SETUP.md
    ├── REVENUECAT_INTEGRATION_RUNBOOK.md
    ├── FIREBASE_SETUP.md, FIREBASE_EMULATOR_SETUP.md, IOS_SETUP.md, ANDROID_SETUP.md, …
    ├── SETTLEMENT_GATEWAY_TESTING_POLICY.md
    ├── SETTLEMENT_PROVIDER_RECOMMENDATION_AND_RUNBOOK.md
    ├── DETAILED_CODE_CHANGES.md
    └── local-entitlement-test.sh
```

The deploy scripts live in `traxettle-rush/scripts/` (`api-deployment/`, `web-deployment/`), and the
mobile build scripts in `traxettle-rush/apps/mobile/scripts/`.

## Quick Links

### Getting Started
- **[Local Development](runbook/LOCAL_DEVELOPMENT.md)** — 6 run modes (emulator/real Firebase × web/mobile)
- **[Features](app/Functional.md)** — every feature and its status, including money pooling (§16)
- **[Regression Suite](runbook/REGRESSION_SUITE.md)** — run every automated test with one command; what CI runs
- **[Money Pooling — Run & Test](runbook/MONEY_POOLING_TESTING.md)** — automated suites, quick local run, hand-testing checklist per use case
- **[iOS Subscriptions (RevenueCat)](runbook/IOS_SUBSCRIPTIONS_SETUP.md)** — App Store Connect, RevenueCat, builds, sandbox testing and App Review checklist
- **Doctor Tool UI** — guided, layman-friendly setup flow:
  - Start it from repo root: `cd traxettle-rush/tools/doctor-tool && npm run dev`
  - Then open the printed localhost URL in your browser

### Deploying
- **[Money Pooling Release](deployment/RELEASE_MONEY_POOLING.md)** — merge, deploy the API and web, build both apps, store steps
- **[Deployment Runbook](deployment/DEPLOYMENT_RUNBOOK.md)** — Full first-time deployment guide (Firebase, Cloud Run, mobile builds, stores)
- **[Deployment Channels](deployment/DEPLOYMENT_CHANNELS.md)** — Per-channel build & deploy commands (Web, Android, iOS)
- **[First Release Checklist](deployment/FIRST_RELEASE_CHECKLIST.md)** — Ordered checklist for initial release
- **[App Review Notes](deployment/APP_REVIEW_RESPONSE.md)** — Review notes and replies for App Store submissions

### Reference
- **[Firebase Setup](utility/FIREBASE_SETUP.md)** — Auth, Firestore, Storage, service accounts, security rules
- **[Email-link Sign-in](utility/EMAIL_LINK_SIGN_IN.md)** — the `/auth/email-link` page that hands the email's link to the app; plan for universal links and App Links
- **[RevenueCat Setup](utility/REVENUECAT_SETUP.md)** — products, entitlement, offering and descriptions
- **[RevenueCat Integration](utility/REVENUECAT_INTEGRATION_RUNBOOK.md)** — Webhook setup, entitlement mapping, smoke tests
- **[Tier Entitlement Matrix](utility/TIER_ENTITLEMENT_ENV_MATRIX.md)** — Free/Pro capabilities per environment
- **[Tier Switch Testing](utility/TIER_SWITCH_TESTING_GUIDE.md)** — How to test tier switching locally and in staging
- **[Settlement Gateway Policy](utility/SETTLEMENT_GATEWAY_TESTING_POLICY.md)** — Mock vs real payment safety controls
- **[Pro/Free Checklist](utility/PRO_FREE_IMPLEMENTATION_CHECKLIST.md)** — Implementation status for tier-based features
- **[Settlement Provider Guide](utility/SETTLEMENT_PROVIDER_RECOMMENDATION_AND_RUNBOOK.md)** — Razorpay (INR) + Stripe (intl) integration plan
- **[Settlement Code Changes](utility/DETAILED_CODE_CHANGES.md)** — Detailed code-level changes for payment integration
- **[Design Document](utility/DESIGN_DOCUMENT.md)** — Core application architecture and design decisions
- **[Money Pooling Design](utility/MONEY_POOLING_DESIGN.md)** — Pool funding model, use cases, ledger maths, overdraft, API and UI (with as-built notes)
- **[Money Pooling Phase 2 Plan](utility/MONEY_POOLING_PHASE2_PLAN.md)** — hand-overs, netting, group pools as Pro, free trial; store and console text (§11)
- **[Money Pooling Phase 3](utility/MONEY_POOLING_PHASE3_PROPOSAL.md)** — spender lists, approvers, expenses in another currency (as built: §9)

## Current Auth Session Behavior

The app currently allows multi-device concurrent login. Signing in on one device does not automatically sign out another device.

### Multi-Device Behavior Matrix

| Action | Existing device session | New device session | Current behavior |
| --- | --- | --- | --- |
| Email/password login on device B while already logged in on device A | Remains active | New session is created | Both devices stay signed in |
| Google login on device B while already logged in on device A | Remains active | New session is created | Both devices stay signed in |
| Register on device B with the same email as an existing account | Remains active | Registration is rejected | User must log in instead |
| Google login on device B for an email that already has an email/password account | Remains active | Existing account is reused | Google is linked to the existing account instead of creating a duplicate |
| Logout on one device | That device signs out | Other active device sessions remain active unless all sessions are explicitly revoked | Single-device logout by default |
| Password change | Other existing sessions should be revoked as part of the security flow | User must re-authenticate on other devices | Sensitive credential change |

### Notes

- Backend login creates a separate `sessionId` per successful login, so multiple active sessions are supported by design.
- Duplicate registration for the same email is not supported.
- Account-linking behavior now prefers reusing an existing email account when the same email later signs in with Google.
- Session revocation is server-side for logout and sensitive actions, but the product does not currently enforce single-device-only login.

## Current Payment Behavior

Traxettle currently separates `in-app subscription purchase` from `event settlement`.

### Google Play / App Store subscriptions

- `Pro upgrade` inside the Android Play-distributed app uses Google Play Billing.
- `Pro upgrade` inside the iOS app should use the Apple in-app purchase flow.
- Settlement gateways such as Razorpay or BillDesk are **not** the mechanism for unlocking Pro in the mobile store apps.
- If Google Play merchant or BillDesk verification is pending, that can block Android in-app subscription purchase even when the rest of the app works.

### Event settlement

- The default settlement experience remains the original external-payment model:
  - users pay outside the app using any method they want
  - then mark the settlement as paid inside Traxettle
  - payees confirm receipt inside Traxettle
- This is the current default production behavior.

### Settlement gateway pilot flag

- `SETTLEMENT_GATEWAY_PILOT_ENABLED`
  - default: `false` / unset
  - effect when off:
    - only `manual` settlement is exposed
    - the final settlement modal looks like the legacy/manual flow
    - Razorpay and BillDesk settlement options stay hidden
  - effect when on:
    - settlement gateway options can be exposed for pilot/testing
    - backend provider routes for Razorpay become available again

### Important distinction

- `Razorpay` and `BillDesk` in Traxettle refer to optional settlement/payment-routing experiments for event settlement.
- They do **not** replace Google Play Billing or App Store in-app purchases for mobile subscriptions.
