import {currentBanks, database, isAdmin, json, readBody} from '../../../lib/survey/server';
import {demoBanks, normalizeQuestion, parseBank, type Drawn} from '../../../lib/survey/banks';
import {surveyCsv, type ExportRecord} from '../../../lib/survey/csv-export';
import {aiUseChoiceCount, isChoice} from '../../../lib/survey/follow-up';

export const dynamic = 'force-dynamic';
const denied = () => json({error:'请使用管理员账号登录。'},403);
const identity = (q: Drawn) => JSON.stringify([q.slot,q.id,q.stem,q.options,q.specialOptions ?? []]);

export async function GET(req: Request) {
  if (!await isAdmin()) return denied();
  const params = new URL(req.url).searchParams;
  const mode = params.get('mode') === 'live' ? 'live' : 'demo';
  const db = database();
  const tab = params.get('tab');
  if (tab === 'banks') {
    const banks = await currentBanks();
    return json(banks.map(b => ({slot:b.slot,name:b.name,count:b.questions.length,revision:b.revision})));
  }
  if (tab === 'records') {
    const page = Math.max(0, parseInt(params.get('page') || '0',10) || 0);
    const rows = await db.prepare(`SELECT receipt, submitted, excluded_from_stats AS excluded,
      CASE WHEN review_scope IS NULL AND review_indices IS NULL THEN 'legacy' WHEN review_submitted IS NULL THEN 'pending' ELSE 'complete' END AS reviewStatus,
      CASE WHEN review_scope='overall' THEN 'overall' WHEN review_indices IS NOT NULL THEN 'individual' END AS reviewScope
      FROM forms WHERE mode=? AND submitted IS NOT NULL ORDER BY submitted DESC, receipt LIMIT 31 OFFSET ?`).bind(mode,page*30).all();
    return json({records:rows.results.slice(0,30),more:rows.results.length>30});
  }
  if (tab === 'export') {
    const {results} = await db.prepare(`SELECT receipt, submitted, questions, answers, ai_use AS aiUse,
      review_scope AS reviewScope, review_answers AS reviewAnswers, review_submitted AS reviewSubmitted
      FROM forms WHERE mode=? AND submitted IS NOT NULL AND excluded_from_stats=0
      ORDER BY submitted, receipt`).bind(mode).all<ExportRecord>();
    return new Response(surveyCsv(results), {headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="psychotes-${mode}.csv"`,
      'Cache-Control': 'private, no-store',
    }});
  }
  if (tab === 'detail') {
    const row = await db.prepare(`SELECT questions, answers, submitted, receipt, excluded_from_stats AS excluded,
      ai_use AS aiUse, review_scope AS reviewScope, review_indices AS reviewIndices, review_answers AS reviewAnswers, review_submitted AS reviewSubmitted
      FROM forms WHERE mode=? AND receipt=? AND submitted IS NOT NULL`).bind(mode,params.get('receipt') || '').first<{
      questions: string; answers: string; submitted: number; receipt: string; excluded: number; aiUse: number | null;
      reviewScope: string | null; reviewIndices: string | null; reviewAnswers: string | null; reviewSubmitted: number | null;
    }>();
    if (!row) return json({error:'没有找到这份答卷。'},404);
    return json({...row,
      questions: (JSON.parse(row.questions) as Drawn[]).map(normalizeQuestion),
      answers: JSON.parse(row.answers),
      reviewIndices: row.reviewIndices ? JSON.parse(row.reviewIndices) : [],
      reviewScope: row.reviewScope ?? (row.reviewIndices ? 'individual' : null),
      overallAnswer: row.reviewScope === 'overall' && row.reviewAnswers ? JSON.parse(row.reviewAnswers) : null,
      reviewAnswers: row.reviewScope !== 'overall' && row.reviewAnswers ? JSON.parse(row.reviewAnswers) : [],
    });
  }
  if (tab === 'ai-frequency') {
    const {results} = await db.prepare(`SELECT ai_use AS score, COUNT(*) AS count FROM forms
      WHERE mode=? AND submitted IS NOT NULL AND excluded_from_stats=0 AND ai_use IS NOT NULL
      GROUP BY ai_use`).bind(mode).all<{score: number; count: number}>();
    const counts = Array.from({length: aiUseChoiceCount}, () => 0);
    for (const {score, count} of results) {
      if (isChoice(score, aiUseChoiceCount)) counts[score] = count;
    }
    return json({counts});
  }
  if (tab === 'stats') {
    const banks = mode === 'demo' ? demoBanks : await currentBanks();
    const stats = new Map<string,{q:Drawn;votes:number[];current:boolean}>();
    for (const b of banks) for (const item of b.questions) {
      const q = {...item,slot:b.slot,bank:b.name};
      stats.set(identity(q),{q,votes:[0,0,0,0],current:true});
    }
    const rows = await db.prepare(`SELECT q.value AS question, json_extract(f.answers,'$[' || q.key || ']') AS choice, count(*) AS n
      FROM forms f, json_each(f.questions) q
      WHERE f.mode=? AND f.submitted IS NOT NULL AND f.excluded_from_stats=0 GROUP BY q.value,choice`).bind(mode).all<{question:string;choice:number;n:number}>();
    for (const row of rows.results) {
      const q = normalizeQuestion(JSON.parse(row.question) as Drawn);
      const key = identity(q);
      const entry = stats.get(key) ?? {q,votes:[0,0,0,0],current:false};
      entry.votes[row.choice] += row.n;
      stats.set(key,entry);
    }
    return json([...stats.values()].sort((a,b)=>a.q.slot-b.q.slot || a.q.id.localeCompare(b.q.id)));
  }
  return json({error:'未知页面。'},400);
}

export async function POST(req: Request) {
  if (!await isAdmin()) return denied();
  const b = await readBody(req);
  if (b?.action === 'set-record-exclusion') {
    const {mode, receipt, excluded} = b;
    if ((mode !== 'live' && mode !== 'demo') || typeof receipt !== 'string' || !receipt || typeof excluded !== 'boolean') {
      return json({error:'无效的答卷标记请求。'},400);
    }
    const change = await database().prepare('UPDATE forms SET excluded_from_stats=? WHERE mode=? AND receipt=? AND submitted IS NOT NULL')
      .bind(excluded ? 1 : 0, mode, receipt).run();
    return change.meta.changes ? json({excluded}) : json({error:'没有找到这份答卷。'},404);
  }
  if (!b || typeof b.slot !== 'number' || !Number.isInteger(b.slot) || b.slot<1 || b.slot>8 || typeof b.source !== 'string') return json({error:'请选择题库和 Markdown 文件。'},400);
  let bank;
  try { bank = parseBank(b.source); } catch (e) {return json({error:(e as Error).message},400);}
  if (b.action === 'preview') return json(bank);
  if (b.action !== 'import') return json({error:'未知操作。'},400);
  const db = database();
  const values = [bank.name, JSON.stringify(bank.questions), crypto.randomUUID()];
  const change = typeof b.revision === 'string'
    ? await db.prepare('UPDATE banks SET name=?, questions=?, revision=? WHERE slot=? AND revision=?').bind(...values,b.slot,b.revision).run()
    : await db.prepare('INSERT OR IGNORE INTO banks(name, questions, revision, slot) VALUES(?,?,?,?)').bind(...values,b.slot).run();
  return change.meta.changes ? json({ok:true}) : json({error:'此题库已在其他页面更新，请重新载入并预览。'},409);
}
