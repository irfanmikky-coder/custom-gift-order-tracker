# Free Netlify Deployment Guide

This branch can host both the React frontend and the secure Firebase Admin API on the existing Netlify site. The API runs as a Netlify Function, so a separate paid server or Render service is not required for this setup.

## 1. Firebase project preparation

1. Confirm the existing Firebase project is customer-gift-order-tracker.
2. Confirm Email/Password sign-in is enabled.
3. Confirm the administrator account exists in Firebase Authentication.
4. Use the backend service account that has Firestore data access and Firebase Authentication Viewer (roles/firebaseauth.viewer) for revoked-token checks.
5. Generate/download its JSON key only through Google Cloud/Firebase Console. Never paste the private key into ChatGPT, GitHub, or a frontend variable.

The known Firebase web app configuration is public client configuration. It is not a substitute for backend authorization.

## 2. Netlify build configuration

The root netlify.toml configures the monorepo:

- Base: repository root
- Build: install and build the React frontend, then install backend dependencies for the function bundle
- Publish: frontend/dist
- Functions: backend/netlify/functions
- API routing: /api/* is rewritten to the Netlify api function
- SPA routing: all other routes fall back to index.html

The frontend uses same-origin /api in production. Do not set VITE_API_URL on Netlify unless intentionally pointing to a separate API host.

## 3. Required Netlify environment variables

In Netlify Project configuration → Environment variables, add these values. Make sure the Firebase backend values are available to Functions at runtime, not only during builds.

Public frontend build variables:
- VITE_FIREBASE_API_KEY
- VITE_FIREBASE_AUTH_DOMAIN
- VITE_FIREBASE_PROJECT_ID
- VITE_FIREBASE_STORAGE_BUCKET
- VITE_FIREBASE_MESSAGING_SENDER_ID
- VITE_FIREBASE_APP_ID

Private function runtime variables:
- FIREBASE_SERVICE_ACCOUNT_JSON: the complete JSON key for the backend service account. Store it as a secret; never add it to Git or a VITE_* variable.
- ADMIN_UIDS: comma-separated Firebase Authentication UIDs allowed to administer orders.
- ALLOWED_ORIGINS: exact production site origin, for example https://custom-gift-order-tracker.netlify.app.

Do not add FIREBASE_SERVICE_ACCOUNT_JSON or ADMIN_UIDS to build-only scopes. They must be available to Functions.

## 4. Verify the deployment before changing Firestore rules

After Netlify publishes the security branch preview or approved production build, verify:

1. https://YOUR-SITE.netlify.app/api/health returns {"status":"ok"}.
2. Customer order creation returns a tracking code once.
3. Tracking displays progress only and does not expose customer contact details or private notes.
4. Admin login succeeds for the allowlisted UID.
5. A signed-in non-admin account is rejected.
6. Admin dashboard, order list, order details, and status updates work.
7. An unapproved origin receives 403.
8. Browser direct Firestore reads/writes are denied by the checked-in rules after the cutover.

Do not apply restrictive production Firestore rules while the legacy frontend is still the active production app. The currently published legacy frontend reads Firestore directly and will stop working if those rules are applied before the replacement app is live.

## 5. Existing customer orders

Existing orders stay in the same Firestore orders collection. The secure API can display existing records to allowlisted admins. Old records do not contain the new tracking-code hash, so the new public tracking flow will not work for those orders unless a customer identity verification and safe token-issuance process is performed.

No data reset is required for this upgrade. Do not delete the existing orders collection as a deployment shortcut.

## 6. Free-plan limits and operational notes

Netlify's Free plan includes Functions, subject to the account's monthly credit and usage limits. Keep an eye on Netlify usage. If usage exceeds the free allowance, the site may stop serving until the next period or plan change; do not enable paid auto-recharge if the requirement is strictly free.

The in-memory rate limiter is per function instance and is not a globally shared counter. It is an abuse-reduction layer, not a substitute for platform-level protection. Review function logs for errors without logging tokens, credentials, or customer personal data.

## 7. Approval and release

A Deploy Preview is not the production site. Merge/publish the replacement only after preview tests and private environment variables are configured. Apply the restrictive Firestore rules only after the replacement is confirmed to work against the intended Firebase project.
