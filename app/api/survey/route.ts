import {database, json, newForm, readBody} from '../../../lib/survey/server';
import {normalizeQuestion, publicQuestion, type Drawn} from '../../../lib/survey/banks';
import {
  focusOptions, isChoice, maxOtherLength, originalCount, otherReason, reasonOptions, reviewCount,
  type OriginalSubmission, type ReviewAnswer,
} from '../../../lib/survey/follow-up';

export const dynamic = 'force-dynamic';

export async function GET() {
  const count = await database().prepare('SELECT COUNT(*) n FROM banks').first<number>('n');
  return json({mode:count === originalCount ? 'live' : 'demo'});
}

export async function POST(req: Request) {
  const body = await readBody(req);
  if (body?.action === 'start') return json(await newForm(), 201);
  if (!body || typeof body.token !== 'string') return json({error:'无效的答卷请求。'},400);
  if (body.action === 'submit') return submitOriginal(body.token, body.answers, body.aiUse);
  if (body.action === 'review') return submitReview(body.token, body.reviews);
  return json({error:'无效的答卷请求。'},400);
}

function drawReviewIndices() {
  const pool = Array.from({length: originalCount}, (_, index) => index);
  return Array.from({length: reviewCount}, () => {
    // Reject the extra byte values so each remaining index is equally likely.
    const limit = 256 - 256 % pool.length;
    const sample = new Uint8Array(1);
    do { crypto.getRandomValues(sample); } while (sample[0] >= limit);
    return pool.splice(sample[0] % pool.length, 1)[0];
  });
}

async function submitOriginal(token: string, answers: unknown, aiUse: unknown) {
  if (!Array.isArray(answers) || answers.length !== originalCount || !answers.every(a => isChoice(a, 4))) {
    return json({error:'请为每道题选择一个选项。'},400);
  }
  if (!isChoice(aiUse, 11)) return json({error:'请选择 0 到 10 的 AI 使用强度。若页面没有评分题，请刷新后继续。'},400);
  const db = database();
  const [, lookup] = await db.batch([
    db.prepare('UPDATE forms SET answers=?, submitted=?, ai_use=?, review_indices=? WHERE token=? AND submitted IS NULL')
      .bind(JSON.stringify(answers), Date.now(), aiUse, JSON.stringify(drawReviewIndices()), token),
    db.prepare('SELECT receipt, questions, review_indices, review_submitted FROM forms WHERE token=?').bind(token),
  ]);
  const row = lookup.results[0] as {
    receipt: string; questions: string; review_indices: string | null; review_submitted: number | null;
  } | undefined;
  if (!row) return json({error:'答卷不存在。'},404);
  const indices: number[] = row.review_indices ? JSON.parse(row.review_indices) : [];
  const reviewComplete = !indices.length || row.review_submitted !== null;
  const questions: Drawn[] = JSON.parse(row.questions);
  const result: OriginalSubmission = {
    receipt: row.receipt,
    review: reviewComplete ? [] : indices.map(index => ({index, question: publicQuestion(normalizeQuestion(questions[index]))})),
    reviewComplete,
  };
  return json(result);
}

async function submitReview(token: string, reviews: unknown) {
  const db = database();
  const row = await db.prepare('SELECT receipt, review_indices, review_submitted FROM forms WHERE token=?')
    .bind(token).first<{receipt: string; review_indices: string | null; review_submitted: number | null}>();
  if (!row) return json({error:'答卷不存在。'},404);
  if (!row.review_indices) return json({error:'请先提交八道原题和 AI 使用强度。'},409);
  if (row.review_submitted !== null) return json({receipt: row.receipt});

  const indices: number[] = JSON.parse(row.review_indices);
  if (!Array.isArray(reviews) || reviews.length !== indices.length) return invalidReview();
  const answers: ReviewAnswer[] = [];
  for (const [position, answer] of reviews.entries()) {
    if (!answer || answer.index !== indices[position] || !isChoice(answer.focus, focusOptions.length)
      || !isChoice(answer.reason, reasonOptions.length)) return invalidReview();
    if (answer.reason === otherReason && answer.other !== undefined
      && (typeof answer.other !== 'string' || answer.other.trim().length > maxOtherLength)) return invalidReview();
    answers.push({index: answer.index, focus: answer.focus, reason: answer.reason,
      other: answer.reason === otherReason ? (answer.other ?? '').trim() : ''});
  }
  await db.prepare('UPDATE forms SET review_answers=?, review_submitted=? WHERE token=? AND review_submitted IS NULL')
    .bind(JSON.stringify(answers), Date.now(), token).run();
  return json({receipt: row.receipt});
}

const invalidReview = () => json({error:'请完成抽中的两题回看，每个追问请选择一项。'},400);
