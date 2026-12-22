import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { healJsonOutput, normalizeRoleOutput } from '../api/_lib/preparation-ai/healer.js';
import { buildRoleSystemPrompt, ROLE_PROMPTS } from '../api/_lib/preparation-ai/prompts.js';
import { renderRichMarkdown } from '../public/js/markdown.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}\n        ${err?.stack || err}`);
  }
}

console.log('\n=== ARIXCLAT V9 HARDENING & SELF-HEALING RED-TEAM AUDIT ===\n');

// 1. Existing AI Performance Analyst 100% Untouched
await test('Non-negotiable: api/_lib/groq.js is 100% byte-for-byte untouched', async () => {
  const buf = fs.readFileSync(path.join(ROOT, 'api/_lib/groq.js'));
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  assert.strictEqual(sha, 'b26cefc0634320ff75a62fab404edbd475b3a8270685810d4f6a2eddeb6aa3a5', 'groq.js was modified!');
});

// 2. All 13 V9 Preparation-AI roles present & isolated
await test('Isolated api/_lib/preparation-ai/prompts.js defines all 13 roles with Shared Base prompt', async () => {
  const expectedRoles = [
    'input_parser', 'mock_extractor', 'question_diagnosis', 'ai_tutor',
    'practice_generator', 'practice_reviewer', 'revision_builder',
    'current_affairs_editor', 'library_tutor', 'preparation_twin',
    'planner_advisor', 'weekly_strategist', 'question_tagger'
  ];
  for (const r of expectedRoles) {
    assert.ok(ROLE_PROMPTS[r], `Missing role prompt: ${r}`);
    const full = buildRoleSystemPrompt(r);
    assert.ok(full.toLowerCase().includes('you are not the existing arixclat ai performance analyst'));
  }
});

// 3. 7-Stage Silent Self-Healing JSON Parser
await test('Self-Healer recovers <think> blocks, markdown fences, trailing commas, and raw newlines inside strings', async () => {
  const mangled = `<think>Let me solve this carefully...</think>
Here is your JSON:
\`\`\`json
{
  "status": "answered",
  "short_answer": "Strict liability applies when
a hazardous substance escapes.",
  "teaching_explanation": "Line 1
Line 2",
  "reasoning_steps": ["Step 1", "Step 2",],
}
\`\`\`
Hope this helps!`;

  const res = healJsonOutput(mangled);
  assert.strictEqual(res.ok, true, `Failed to heal mangled JSON: ${JSON.stringify(res)}`);
  assert.strictEqual(res.healed, true);
  assert.strictEqual(res.data.status, 'answered');
  assert.ok(res.data.reasoning_steps.length >= 1);
});

await test('Self-Healer auto-closes truncated JSON without throwing', async () => {
  const truncated = `{"status": "answered", "short_answer": "Main idea is privacy", "reasoning_steps": ["Check paragraph 1", "Eliminate extreme option`;
  const res = healJsonOutput(truncated);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.data.status, 'answered');
  assert.ok(res.data.reasoning_steps.length >= 1);
});

await test('Self-Healer handles plain-text non-JSON response gracefully (never crashes)', async () => {
  const plain = 'Sorry, here is the explanation in plain text: **Article 21** protects life and personal liberty.';
  const res = healJsonOutput(plain);
  assert.strictEqual(res.ok, false);
  const { normalized, markdown } = normalizeRoleOutput('ai_tutor', res.data, res.rawText, { locked_test_mode: false });
  assert.strictEqual(normalized.status, 'answered');
  assert.ok(markdown.includes('Article 21'));
});

// 4. Schema & Taxonomy Guards
await test('Role Normalizer blocks pipe-enum hallucinations, invented taxonomy codes, locked-test leaks & count mismatches', async () => {
  // Locked test mode strips option_review even if LLM emitted it
  const tutorLock = normalizeRoleOutput('ai_tutor', {
    status: 'answered|test_locked',
    short_answer: 'Focus on the principle first.',
    option_review: [{ option: 'A', verdict: 'correct', reason: 'Leak!' }]
  }, '', { locked_test_mode: true });
  assert.strictEqual(tutorLock.normalized.status, 'test_locked');
  assert.strictEqual(tutorLock.normalized.option_review.length, 0, 'Locked test mode must strip option_review!');

  // Question diagnosis drops fake skill & coerces fake error_code to NOT_SURE
  const diag = normalizeRoleOutput('question_diagnosis', {
    status: 'supported',
    suggested_skill_tags: [
      { skill_key: 'le_fact_application', evidence: 'ok', confidence: 0.8 },
      { skill_key: 'invented_skill_xyz', evidence: 'hallucinated', confidence: 0.9 }
    ],
    diagnosis_candidates: [
      { error_code: 'FAKE99', root_cause: 'Made up', evidence: 'none', confidence: 0.9 }
    ]
  }, '', { section: 'legal' });
  assert.strictEqual(diag.normalized.suggested_skill_tags.length, 1);
  assert.strictEqual(diag.normalized.suggested_skill_tags[0].skill_key, 'le_fact_application');
  assert.strictEqual(diag.normalized.diagnosis_candidates[0].error_code, 'NOT_SURE');

  // Input parser enforces total == correct + wrong + skipped
  const parsedAct = normalizeRoleOutput('input_parser', {
    status: 'parsed',
    activity_type: 'practice_aggregate',
    draft: { total_questions: 10, correct: 6, wrong: 3, skipped: 3 }
  }, '');
  assert.strictEqual(parsedAct.normalized.status, 'needs_clarification');
  assert.strictEqual(parsedAct.normalized.validation.counts_reconcile, false);
});

// 5. Self-Healing Markdown Renderer
await test('Markdown renderer silently strips <think> tags, closes unclosed fences/math, and unwraps leaked JSON', async () => {
  const html1 = renderRichMarkdown('<think>secret chain</think>### Title\n\n$$\nx^2 + y^2 = z^2');
  assert.ok(!html1.includes('secret chain'));
  assert.ok(html1.includes('Title'));

  const html2 = renderRichMarkdown(JSON.stringify({ teaching_explanation: 'Clean **healed** answer.' }));
  assert.ok(html2.includes('<strong>healed</strong>'));
  assert.ok(!html2.includes('{"teaching_explanation"'));
});

// 6. Side-by-Side Split-Pane UI & SQL Finalization Check
await test('Side-by-Side Passage & Questions UI present in CSS, Practice Lab, and Mock Studio + SQL finalized', async () => {
  const css = fs.readFileSync(path.join(ROOT, 'public/css/styles.css'), 'utf8');
  assert.ok(css.includes('.exam-split-grid'));
  assert.ok(css.includes('.exam-passage-pane'));
  assert.ok(css.includes('.exam-questions-pane'));

  const pl = fs.readFileSync(path.join(ROOT, 'public/js/views/practiceLab.js'), 'utf8');
  assert.ok(pl.includes('exam-split-grid') && pl.includes('exam-passage-pane'));

  const mk = fs.readFileSync(path.join(ROOT, 'public/js/views/mocks.js'), 'utf8');
  assert.ok(mk.includes('exam-split-grid') && mk.includes('v9-mock-studio-card') && mk.includes('/api/preparation/diagnose-question'));

  const sql = fs.readFileSync(path.join(ROOT, 'supabase_v9_patch.sql'), 'utf8');
  assert.ok(sql.includes('passage_text') && sql.includes('ai_prep_runs') && sql.includes('GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role'));
});

// 7. Zero Syntax Errors & Zero Broken Frontend ES Imports
await test('Zero syntax errors across all JS files and zero broken ES imports in public/js', async () => {
  function walk(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, out);
      else if (entry.name.endsWith('.js')) out.push(full);
    }
    return out;
  }
  const allJs = walk(ROOT);
  for (const f of allJs) {
    execSync(`node --check "${f}"`, { stdio: 'pipe' });
  }

  const pubFiles = walk(path.join(ROOT, 'public/js'));
  const exportMap = {};
  for (const f of pubFiles) {
    const code = fs.readFileSync(f, 'utf8');
    const exps = new Set();
    for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) exps.add(m[1]);
    for (const m of code.matchAll(/export\s*\{([^}]+)\}/g)) {
      for (const p of m[1].split(',')) {
        const cleaned = p.trim().split(/\s+as\s+/);
        const name = (cleaned[1] || cleaned[0]).trim();
        if (name) exps.add(name);
      }
    }
    if (/export\s+default\b/.test(code)) exps.add('default');
    exportMap[path.resolve(f)] = exps;
  }
  for (const f of pubFiles) {
    const code = fs.readFileSync(f, 'utf8');
    for (const m of code.matchAll(/import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]/g)) {
      const rel = m[2];
      if (!rel.startsWith('.')) continue;
      const target = path.resolve(path.dirname(f), rel);
      assert.ok(exportMap[target], `Missing module ${rel} imported by ${f}`);
      const names = m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean);
      for (const n of names) {
        assert.ok(exportMap[target].has(n), `Broken import '${n}' from '${rel}' in ${f}`);
      }
    }
  }
});

console.log(`\n=== HARDENING AUDIT COMPLETE: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
