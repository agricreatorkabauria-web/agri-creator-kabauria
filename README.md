# AGRI CREATOR KABAURIA

Creator affiliate portal prototype.

## Deployment
Target: GitHub Pages. One-time setup required: open repository Settings > Pages, then set Build and deployment > Source to GitHub Actions. After that, the workflow deploys on pushes to main. Frontend uses Supabase JS v2 with a public publishable key. Row ownership and privileges are enforced by Supabase RLS.

## Implemented in this first build
- Public creator registration with name and phone only.
- Admin approval provisions a phone Auth account and assigns a unique random `AGK-` plus five-digit Creator ID.
- Creator login using Creator ID + registered phone + WhatsApp OTP (requires Twilio/Twilio Verify setup in Supabase).
- Creator profile, externally hosted video-link submission, and creator-scoped video/commission history.
- Creator-specific video and commission summary views.
- Sign out and session restore.

## Not yet implemented
- Cloudflare R2 direct uploads.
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

Each approved creator receives a unique random ID in the format `AGK-` plus five digits (for example `AGK-28640`). Admins can search the creator register by ID, name, or phone and use the copy-ID button to share the ID again if a creator forgets it. The ID is an identifier, not a login credential. Login flow: creator enters the issued `AGK-12345` ID and registered phone. The `creator-auth` Edge Function validates both values before requesting WhatsApp OTP. After OTP verification, the Supabase Auth account is already linked to that creator record by the admin approval process.

## WhatsApp OTP provider setup

The `creator-auth` Edge Function is deployed to Supabase; its source is tracked at `supabase/functions/creator-auth/index.ts`. It uses Supabase-injected backend keys only. Never copy a service-role or secret key into GitHub or browser code.

Before real OTP messages can be sent, open Supabase Dashboard > Authentication > Sign In / Providers > Phone, enable phone sign-in, and configure a Twilio provider. Supabase supports WhatsApp delivery only with Twilio or Twilio Verify. Twilio Verify is the simpler route for WhatsApp OTP; alternatively Twilio Programmable Messaging requires a WhatsApp sender and approved Content Template. Add provider credentials only in Supabase Auth settings, never in this repository.

The browser verifies the six-digit code with Supabase Auth using the phone OTP verification flow. The Edge Function provisions a phone Auth account at admin approval and only sends OTP when the ID + phone pair matches an active creator. OTP requests are rate-limited and failed/mismatched attempts are recorded without exposing creator records.

## WhatsApp number uniqueness

Creator registration accepts one unique Indonesian WhatsApp number per creator. Phone numbers are normalized before saving, so `0812...` and `+62812...` are treated as the same number. A number used by an active creator or by a pending/approved application is rejected with a clear duplicate-number message. A rejected application may reapply using the same number.

## First video and creator content rights

Creator registration now requires selecting a first video file and accepting `AGK-CREATOR-TERMS-v1`. The form previews the selected file locally and sends only its file name, MIME type, and byte size to `creator_applications`, together with the acceptance version and server-recorded acceptance time.

**The original video binary is not uploaded or persisted yet.** Admins see the file metadata and the accepted terms, and approval creates a placeholder entry in the video review queue marked `pending_storage`. It cannot be played or downloaded until a storage provider is connected.

The terms state that copyright and ownership remain with the creator. The creator grants the platform a limited, non-exclusive permission to edit and publish the video on official platform accounts for relevant affiliate product promotion. This does not transfer copyright or permit unrelated resale/licensing. Creators confirm they have necessary rights/permissions for all people, music, images, and other material in their video.

## TikTok and Facebook publication records

The admin publication panel records one publication per video and platform (`tiktok` or `facebook`). After a video has been published from the official TikTok/Facebook app, an admin copies that post's URL into the panel and saves it. The database upserts by `video_id, platform`, so editing the link updates that platform record rather than creating duplicate rows. The creator's Video Saya page reads publication rows through owner-scoped RLS and displays the link, platform, status, and publication time.

This is a manual link-capture step after external publishing, not yet automatic platform detection or direct publishing. Automatic publishing/link capture requires:
- TikTok Content Posting API app registration, account OAuth authorization with `video.publish`, Direct Post product settings, verified media source/domain, and a completed TikTok app audit for public visibility. Un-audited Direct Post content is private-only.
- Meta app/Page authorization and Page access token with the Page's `CREATE_CONTENT` task and Graph API permissions such as `pages_manage_posts`, `pages_read_engagement`, and `pages_show_list`.
- Video file storage/hosting and backend token storage. Never put long-lived platform tokens in GitHub or browser JavaScript.
