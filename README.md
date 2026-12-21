This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

### Advertising rollout

Ad slots default to `AUDIT_PRE_APPROVAL`, which reserves layout space without
loading advertising scripts. Set `NEXT_PUBLIC_AD_MODE=LIVE_ADSENSE` only after
the site has the required publisher approval and consent setup for its audience,
and configure `NEXT_PUBLIC_ADSENSE_CLIENT_ID` plus the relevant numeric slot
IDs from `.env.example`. Use `DISABLED` to remove ad slots entirely. Review the
live site's policies, consent flow, and Google publisher settings before enabling
ads; no implementation can guarantee an approval outcome.

### Analytics and performance

Vercel Speed Insights is included for production deployments; enable it in the
Vercel project dashboard to review real-user performance and Core Web Vitals.
Google Tag Manager uses container `GTM-ND3TMVQM` by default across all routes.
The container loads only after a visitor opts into analytics; visitors can
change that choice in the footer. Set `NEXT_PUBLIC_GTM_ID` to a different
container ID to override the default. Configure the GA4 Measurement ID as a
Google tag in GTM, and do not also install a separate copy of the same GA4 tag
outside GTM.

### Google Search Console

Set `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` to the verification token provided by
Google Search Console, then deploy the site if you need to change the current
HTML verification token. Keep at least one valid ownership method active (for
example, the Search Console DNS record). Verify the
`https://www.digicybercafe.online` property in Search Console; do not use a
placeholder token.

### Search discovery

The XML sitemap includes the canonical public tools, the tools directory, and
the practical guides. Sign-in, registration, dashboard, and redirect-only
aliases are intentionally not listed. Submitting a sitemap or requesting a
crawl does not guarantee that Google or Bing will index every URL. See
`BING-WEBMASTER-SETUP.md` for owner-side verification and indexing checks.
# Photographer Studio

The `/studio/*` photographer area uses Supabase Auth and Postgres. Existing NextAuth
login and the public `/tools/*` routes remain separate and login-free.

Before deploying the studio:

1. Apply `supabase/migrations/20261203204500_photographer_studio.sql` to the Supabase
   project. Keep the Supabase service-role key server-only; only the Supabase URL and
   anon key use `NEXT_PUBLIC_` variables.
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and
   `SUPABASE_SERVICE_ROLE_KEY` in the hosting environment. Also set
   `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` for production links and
   Google One Tap.
3. In Supabase Auth, enable email confirmations, configure the six-digit email OTP
   template to render `{{ .Token }}`, configure the already-provisioned SMTP sender,
   and enable Google OAuth. Add `/studio/auth/callback` to the Supabase redirect URL
   allow list. Configure the Google OAuth callback URL shown by Supabase.
4. Configure the same Google OAuth client for One Tap and allow the deployed site
   origin. The regular Google sign-in button uses Supabase OAuth and remains available
   when One Tap is not configured.

For local login testing, copy the actual Supabase project URL, anon key, and service-role
key into an untracked `.env.local` file (never commit the service-role key), apply the
Phase 1 migration, enable email OTP/SMTP in Supabase Auth, and restart `npm run dev`.
Google login additionally requires the OAuth settings above. Without the Supabase
configuration, the studio login page remains previewable but authentication is disabled.

## Photographer Studio Phase 2

1. Apply `lib/db/phase2_schema.sql` to the same Supabase project after the Phase 1
   migration. It creates subscription, project, manifest, and payment-ledger tables
   with `auth.uid() = unique_user_id` RLS. Keep Razorpay webhook and order metadata
   tables server-only.
2. After Phase 2, apply `supabase/migrations/20261205223000_studio_admin_profile_read.sql`.
   It grants the server-only permissions needed for profile checks during login and
   for payment-order processing. This is required for projects that already applied
   the earlier schema files.
3. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Add
   `https://www.digicybercafe.online/api/razorpay/webhook` as a Razorpay webhook with
   the `payment.captured` event and the exact same webhook secret.
4. Configure a private Cloudflare R2 bucket and API token, then set the `R2_*` values
   in `.env.example`, including a long random `R2_KEY_PREFIX_SECRET`. Browser upload
   URLs use an HMAC-derived owner prefix, never the internal `unique_user_id`.
   Couple thumbnails are streamed through a public project-link API route, so the R2
   bucket does not need public access or a custom domain. Configure bucket CORS to
   allow the production studio origin to `PUT` `image/webp` objects with the
   `If-None-Match` header.
5. Configure an R2 lifecycle rule for the `projects/` prefix to expire thumbnails
   60 days after upload. The SQL activation RPC records `r2_purge_at` as the intended
   deletion time; the R2 lifecycle policy performs the actual unattended purge.
6. In Razorpay Checkout, enable UPI. The order uses an authenticated, server-created
   Razorpay order and presents Razorpay's UPI intent/QR option. Captured credits are
   only applied by the signature-verified webhook, never by the browser callback.

Thumbnail conversion runs locally in a Web Worker. Originals stay on the
photographer's device; compressed WebP previews upload directly to R2 using short-lived,
write-once presigned URLs. A draft can be activated only after the server verifies every reserved
object in R2; activation hashes and freezes the filename manifest and atomically
consumes one active subscription credit. Active projects cannot be renamed or receive
new manifest entries. Deletion disables the link and removes R2 objects without
refunding the credit; project selection manifests remain in Postgres.

Public couple selection URLs are bearer links: anyone with a project URL can view the
album and submit votes as either named client. Share these links only with the couple.
