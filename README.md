## V8 Upgrade — Unified Question + Mistake Logging, Light Theme & Smart Analytics
- **Existing Supabase database?** Run `supabase_v8_patch.sql` ONCE in Supabase SQL Editor.
- **Brand new Supabase database?** Run `supabase_schema.sql` ONCE in Supabase SQL Editor.
- **Vercel deployment**: Push all files at the repository root and deploy (zero Vercel environment variables required).

# ArixCLAT V7 — Personal CLAT 2028 Performance Intelligence

## 2-Step Zero-Env Deployment (GitHub + Vercel + Supabase)

1. **Run SQL Once in Supabase SQL Editor**:
   - **Existing database (fixes HTTP 403 `permission denied for table profile` + upgrades to V7)**: Paste and run `supabase_v7_patch.sql` once.
   - **Brand-new database**: Paste and run `supabase_schema.sql` once.
   - Both scripts are 100% idempotent, grant explicit `service_role` table/sequence/function privileges (fixing Supabase's October 30, 2026 default-grant policy change), create `public.users`, add per-user `user_id` isolation across all 19 user tables, and install atomic PostgreSQL RPCs (`arix_credit_ledger`, `arix_claim_reward`).

2. **Deploy to Vercel (ZERO Vercel Environment Variables Needed)**:
   - Push the root contents of this ZIP directly to your GitHub repo and connect to Vercel.
   - Open your deployed URL, click **Create Account**, enter any email + password (instant access, no email verification required), and start logging. Every user's data is strictly isolated by `user_id`.

## Verification
Run `node scripts/redteam-audit.js` locally to verify all 12 schema-strict security, integrity, isolation, and resumable restore tests.
