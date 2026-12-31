# AGRI CREATOR KABAURIA

Creator affiliate portal prototype.

## Current deployment
Static GitHub Pages site. Frontend uses Supabase JS v2 with a public publishable key. Row ownership and privileges are enforced by Supabase RLS.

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
