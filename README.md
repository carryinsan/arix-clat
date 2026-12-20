# ArixCLAT — Personal CLAT 2028 Performance Intelligence & Gamified Progression System

## 1-Minute Vercel Free Tier Deployment
1. **Supabase Setup (Run Once)**: Open your Supabase SQL Editor, paste the entire contents of `supabase_schema.sql`, and click **Run**.
2. **GitHub Push (Keep Repository PRIVATE)**: Extract this ZIP directly into a **Private** GitHub repository (all files sit cleanly at the root, zero empty folders).
3. **Deploy on Vercel Hobby (Free Tier)**: Import the GitHub repo in Vercel. No build command needed (Framework Preset: **Other**, Output Directory: `public`). Vercel deploys `api/index.js` as a **single serverless function** (1 of 12 Hobby limit).
4. **Optional Security Hardening**: You can override backend keys via Vercel Project Environment Variables (`.env.example`) and enable a **Vault PIN** inside **Blueprint & Vault** settings to lock public access to your Vercel URL.

## Architecture Highlights
- **12 Interconnected Systems**: Command Center, Daily Pulse (Express/Standard/Detailed + multi-session + offline queue), Error Vault (132-code hierarchical taxonomy + root cause + 6-stage evidence lifecycle), Mock Intelligence (5 live section cards + Mock Autopsy + Provider Comparison), Performance Intelligence (12 deterministic metrics + 10 advanced detectors + Personal Performance Twin), AI Analyst (Groq 3-key rotating failover + 3-part Evidence Standard), 3D Arix Ascent (Three.js 8-Realm world + 5 Weekly Bosses), 3D Trophy Room & Reward Vault (90 achievements, 5 rarities, 3 non-interchangeable currencies), Reporting Suite (10 reports + jsPDF Premium PDF + CSV/JSON backup), and CLAT 2028 Blueprint Customizer.
- **Zero-Dependency Backend**: Pure Node.js 18+ `fetch` against Supabase PostgREST, Upstash Redis REST, and Groq REST for sub-100ms cold starts.
