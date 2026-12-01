import {database, json, newForm, readBody} from '../../../lib/survey/server';
export const dynamic = 'force-dynamic';

export async function GET() {
  const count = await database().prepare('SELECT COUNT(*) n FROM banks').first<number>('n');
  return json({mode:count === 8 ? 'live' : 'demo'});
}
export async function POST(req: Request) {
  const body = await readBody(req);
  if (body?.action === 'start') return json(await newForm(), 201);
  if (body?.action !== 'submit' || typeof body.token !== 'string') return json({error:'无效的答卷请求。'},400);
  const {answers, token} = body;
  if (!Array.isArray(answers) || answers.length !== 8 || !answers.every(a => Number.isInteger(a) && a >= 0 && a <= 3)) return json({error:'请为每道题选择一个选项。'},400);
  const db = database();
  const [, lookup] = await db.batch([
    db.prepare('UPDATE forms SET answers=?, submitted=? WHERE token=? AND submitted IS NULL').bind(JSON.stringify(answers),Date.now(),token),
    db.prepare('SELECT receipt FROM forms WHERE token=?').bind(token)
  ]);
  return lookup.results.length ? json({receipt:(lookup.results[0] as {receipt:string}).receipt}) : json({error:'答卷不存在。'},404);
}
