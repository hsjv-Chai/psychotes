import { database, requestOrigin } from '@/lib/survey/runtime';
import { demoBanks, normalizeQuestion, publicQuestion, type Bank, type Drawn, type Question } from './banks';
import { originalCount } from './follow-up';

export { database, isAdmin } from '@/lib/survey/runtime';

export function json(data: unknown, status = 200) {
  return Response.json(data, {status, headers: {'Cache-Control': 'private, no-store'}});
}

export async function readBody(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return null;
  const origin = req.headers.get('origin');
  try {
    if (origin && origin !== requestOrigin(req)) return null;
    const data = await req.json();
    return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null;
  } catch { return null; }
}

export async function currentBanks() {
  const result = await database().prepare('SELECT slot,name,questions,revision FROM banks ORDER BY slot').all<{slot: number; name: string; questions: string; revision: string}>();
  return result.results.map(b => ({...b, questions: (JSON.parse(b.questions) as Question[]).map(normalizeQuestion)}));
}

export async function newForm() {
  const current = await currentBanks();
  const live = current.length === originalCount;
  const banks: Bank[] = live ? current : demoBanks;
  const questions: Drawn[] = banks.map(b => ({...b.questions[Math.floor(Math.random() * b.questions.length)], bank:b.name, slot:b.slot}));
  const token = crypto.randomUUID();
  const receipt = crypto.randomUUID();
  const mode = live ? 'live' : 'demo';
  await database().prepare('INSERT INTO forms(token, mode, questions, receipt) VALUES (?,?,?,?)').bind(token,mode,JSON.stringify(questions),receipt).run();
  return {token,mode,questions:questions.map(publicQuestion)};
}
