# ArixCLAT V9 — Adaptive CLAT 2028 AI Preparation System

ArixCLAT V9 is a complete, evidence-driven CLAT UG 2028 preparation system built for Vercel + Supabase + Upstash Redis with zero Vercel environment variables required.

## Key V9 Features
1. **Strict Dual-Provider AI Architecture**:
   - **Groq API Key (AI Analyst ONLY)**: Saved privately per user (`profile.metadata.custom_groq_key`) and used exclusively for AI Analyst performance analysis, weekly briefings, and monthly debriefs (with automatic model fallback `openai/gpt-oss-120b` → `openai/gpt-oss-20b` → `qwen/qwen3.8-27b` and zero-500 deterministic fallback).
   - **Up to 7 Free OpenRouter API Keys (`nvidia/nemotron-3-ultra-550b-a55b:free`)**: Smart least-used + health-aware rotation with automatic cooldown and same-request failover on HTTP 429/402/401/403. Powers **AI Tutor**, **Practice Lab generation**, **Study Library grounded Q&A**, **Current Affairs briefings**, and **Mock Diagnosis**.
2. **Adaptive Preparation Home**: Daily time-budget switcher (`15 / 30 / 45 / 60 / 90 / 120 min`), rest-day protection, evidence-ranked tasks, and next mock recommendation.
3. **Practice Lab**: Curated 100% original starter sets across all 5 CLAT sections + OpenRouter-generated targeted drills + idempotent submission with Change Receipt.
4. **Mock Test Answer-Sheet Import & Diagnosis**: CSV/bundle answer-sheet import with configurable marking scheme (no hardcoded `+1/-0.25`), unverified/pending answer-key gating, idempotent commit, single-question recalculation (`PATCH`), and cascade-safe deletion.
5. **Spaced Repetition (SM-2) Revision Queue**: Automatically schedules wrong answers and low-confidence-correct answers (`confidence_review`) without mislabeling lucky guesses as wrong.
6. **Current Affairs Hub**: Theme-tagged briefings, one-click conversion to revision cards, and OpenRouter briefing generation.
7. **AI Tutor (7 Modes + Locked Test Mode)**: Concept Explainer, Hint Ladder, Socratic Check, Trap Breakdown, Passage Walkthrough, Legal Application, and Mistake Review — with Locked Test Mode (refuses to leak final answer options) and saved chat history.
8. **Study Library (Page-Cited Grounding)**: Upload/save study notes and ask page-cited `[Page N]` questions powered by OpenRouter.
9. **Bayesian Skill Mastery & V9 Analytics**: 31 CLAT skills with exact evidence tiers (`<8` insufficient, `8–19` emerging, `20+` across `>=2` dates provisional), Confidence Calibration, Retention Risk, Data Quality Panel, and What-If Score Simulator.
10. **Rich Markdown + GFM Tables + KaTeX Math Rendering**: Clean XSS-safe rendering across all AI responses in a premium light theme.

## Setup & Deployment
1. Run `supabase_v9_patch.sql` (if upgrading from V8) or `supabase_schema.sql` (fresh database) in Supabase SQL Editor.
2. Push this folder directly to GitHub and deploy on Vercel (no Vercel environment variables needed).
3. In **Settings**, add your **Groq API Key** (for AI Analyst) and up to **7 free OpenRouter API Keys** (for Tutor, Practice Lab, Library & Current Affairs).

## Verification
```bash
node scripts/redteam-audit.js
node scripts/redteam-audit-v9.js
```
