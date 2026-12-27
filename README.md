# ArixCLAT V11.1 — Personal CLAT 2028 Preparation Operating System

ArixCLAT is a full-stack, evidence-grounded **CLAT Preparation Operating System** built for Vercel + Supabase + Upstash Redis. It connects daily planning, syllabus mastery, timed practice, mock autopsies, spaced repetition, current affairs, and 9-module advanced analytics into one closed loop:

> **Plan → Study → Record → Analyse → Correct → Revise → Test → Measure Improvement → Earn Evidence-Backed Recognition**

## What's New in V11.1

1. **Preparation Command System (`Prep Command`)**: 7-day weekly calendar, full task lifecycle (`not_started` → `in_progress` → `partially_completed` / `completed` / `skipped`), Planned vs Actual time (with overlap-aware timer reconciliation and zero fabricated actuals), budget-protected Smart Rescheduling across both custom study blocks and adaptive preparation tasks, and repeatedly postponed task alerts.
2. **Complete CLAT Syllabus Intelligence (`CLAT Syllabus`)**: 40 CLAT topics across all 5 sections with a 7-stage lifecycle (`Not Started` → `Retained`), strictly separating **Syllabus Completion %** from **Verified Demonstrated Mastery %** (unverified outcomes labeled separately as provisional), plus failing-in-mocks and studied-never-tested alerts.
3. **Mock Review Studio 2.0**: Pre-Mock strategy & purpose plans, Post-Review permanent improvement records, one-click push of corrective actions into Preparation Command, and next-3-comparable-mocks follow-up tracking.
4. **Exam Execution Strategy Laboratory**: Strategy experiments gated by a strict **≥3 baseline + ≥3 strategy-confirmed comparable mocks** threshold before declaring a verdict, first-vs-changed answer analysis, and high-time zero-return (`≥90s`) question detection.
5. **Revision Intelligence 2.0**: 10m/20m/30m timed queues, priority queue, per-item snooze/reschedule with honest error reporting, 7-day workload forecast, 7/14/30-day retention effectiveness, and 3-stage mastery (`Reviewed` → `Recalled` → `Applied Later in Test`).
6. **Analytics Action Centre**: Embedded inside `01 Command Overview` with verified 7d/30d/90d deltas, What Improved, What Deteriorated, What's Costing Marks, Evidence Reliability, and Top 3 Priorities with direct navigation.
7. **Current Affairs Coverage & Retention Tracker**: Monthly & theme coverage maps, Studied/Revised/Retained status, >14d unreviewed & >30d backlog alerts, static-background & source-attribution counts, and duplicate-topic warnings.
8. **Meaningful Recognition**: Proof of Improvement Cards (recent-14d consistency with rest days protected), Verified Mastery Certificates (with sample size & date span), and Personal Best Museum (filtered `≥5` attempted Qs per section).
9. **Personal Performance Portfolio & Data Accuracy Audit**: Full formatted HTML/Print portfolio export (preparation timeline, detailed syllabus history, mastery certificates, mock history, and mistake-resolution history), Saved CSV Provider Templates UI, Bulk Question Tagging UI, and comprehensive Undo history.
10. **Installable PWA & Offline App Shell**: `manifest.json` + Service Worker (`public/sw.js`) explicitly precaching all imported ES modules and views while strictly bypassing `/api/*`.
11. **Configurable Exam Countdown & Preparation Phases**: Editable exam date, daily budget, weekly mock target, and custom preparation phases.
12. **Preserved V9/V10 Foundations**: 31-skill Bayesian mastery, 132-code mistake taxonomy, CSV/JSON live-preview import for Daily Practice & Mocks, multi-user isolation, and byte-for-byte untouched Groq AI Analyst (`api/_lib/groq.js`).

## Installation & Deployment

### 1. Database Setup (Supabase)
1. Open your Supabase SQL Editor and run `supabase_schema.sql` once (idempotent).
2. *(Optional)* Run `supabase_v11_patch.sql` for an extra performance index on `app_state_store`. All V11 records persist in `public.app_state_store` (`namespace = 'v11'`, column `data`) with zero mandatory schema migrations.

### 2. Local Development & Testing
```bash
npm test
npm run dev
```
Runs all 5 automated red-team audit suites (V7, V9, V9 Hardening, V10.3 Analytics, and V11.1 12-Pillar Audit).

### 3. Deploy to Vercel
Connect the repository to Vercel and deploy — `vercel.json` routes all `/api/*` endpoints to `api/index.js` and serves the installable PWA frontend from `public/`.
