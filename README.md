# AGRI CREATOR KABAURIA

Creator affiliate portal prototype.

## Deployment
Target: GitHub Pages. One-time setup required: open repository Settings > Pages, then set Build and deployment > Source to GitHub Actions. After that, the workflow deploys on pushes to main. Frontend uses Supabase JS v2 with a public publishable key. Row ownership and privileges are enforced by Supabase RLS.

## Implemented in this first build
- Creator email/password signup and login.
- Profile and creator record initialization after authentication.
- Creator video submission via an externally hosted video link.
- Creator-specific video and commission summary views.
- Sign out and session restore.

## Not yet implemented
- Cloudflare R2 direct uploads.
- Admin tools and secure admin role provisioning.
- TikTok Shop / Shopee affiliate reporting integrations and verified attribution pipeline.
- Production payout workflow.

## Supabase configuration
Project: `glqvogbslefynoyamqxt`
URL: `https://glqvogbslefynoyamqxt.supabase.co`

Only the publishable key is used in browser code. Do not add a service_role or secret key to this repository.

When enabling email confirmations, add the deployed GitHub Pages URL to Supabase Auth > URL Configuration > Redirect URLs.

## Admin portal

Admin URL after Pages deploy: `https://agricreatorkabauria-web.github.io/agri-creator-kabauria/admin/`.

The admin portal requires an authenticated Supabase user whose trusted `app_metadata` contains `{"role":"admin"}`. This claim is read-only from the browser and is also checked by database RLS policies. Do not grant admin using `user_metadata`, and never put a service-role or secret key in this repository.

Create the admin account in Supabase Auth, then assign `role=admin` to that specific Auth user from a trusted server-side/admin context. After the role update, sign out and sign in again so the browser receives a refreshed token.

The admin portal currently supports creator status review, video review/status updates, product management, manually verified sale and commission entry, commission status updates, and publication records. Sales without verified attribution must not be assigned to a creator/video.

## Creator registration and approval flow

Public creator registration asks only for full name and phone number. Submissions are inserted into `public.creator_applications` with pending status. Only admins can read and process applications. New applications appear in the admin portal through Supabase Realtime.

Approving an application calls the `approve_creator_application` database function. It atomically creates an active creator row with a unique `AGK-12345`-style random five-digit ID and marks the application approved. Rejection does not create a creator record. The public form cannot set its own status, creator ID, or admin notes.

Each approved creator receives a unique random ID in the format `AGK-` plus five digits (for example `AGK-28640`). Admins can search the creator register by ID, name, or phone and use the copy-ID button to share the ID again if a creator forgets it. The ID is an identifier, not a login credential. The agreed next login flow is ID + registered phone with WhatsApp OTP; provider setup and creator account/session linking are still a separate next step.
