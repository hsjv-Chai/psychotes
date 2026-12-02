import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../app/chatgpt-auth';
import { demoBanks, normalizeQuestion, publicQuestion, type Bank, type Drawn, type Question } from './banks';

export const database = () => {
  if (!env.DB) throw Error('数据库未连接');
  return env.DB;
};

export async function isAdmin() {
  const user = await getChatGPTUser();
  const expected = env.ADMIN_EMAIL || process.env.ADMIN_EMAIL;
  return !!expected && !!user && user.email.toLowerCase() === expected.trim().toLowerCase();
}

export function json(data: unknown, status = 200) {
  return Response.json(data, {status, headers: {'Cache-Control': 'private, no-store'}});
}

export async function readBody(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return null;
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) return null;
  try {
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
  const live = current.length === 8;
  const banks: Bank[] = live ? current : demoBanks;
  const questions: Drawn[] = banks.map(b => ({...b.questions[Math.floor(Math.random() * b.questions.length)], bank:b.name, slot:b.slot}));
  const token = crypto.randomUUID();
  const receipt = crypto.randomUUID();
  const mode = live ? 'live' : 'demo';
  await database().prepare('INSERT INTO forms(token, mode, questions, receipt) VALUES (?,?,?,?)').bind(token,mode,JSON.stringify(questions),receipt).run();
  return {token,mode,questions:questions.map(publicQuestion)};
}
