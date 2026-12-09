import {database, json, newForm, readBody} from '../../../lib/survey/server';
import {normalizeQuestion, publicQuestion, type Drawn} from '../../../lib/survey/banks';
import {surveyCollectionClosed, surveyClosedMessage} from '../../../lib/survey/collection';
import {
  aiUseChoiceCount, focusOptions, isChoice, maxOtherLength, originalCount, otherReason, reasonOptions,
  type Completion, type OverallAnswer, type OriginalSubmission, type ReviewAnswer,
} from '../../../lib/survey/follow-up';

export const dynamic = 'force-dynamic';

export async function GET() {
  const count = await database().prepare('SELECT COUNT(*) n FROM banks').first<number>('n');
  return json({mode:count === originalCount ? 'live' : 'demo', closed:surveyCollectionClosed});
}

export async function POST(req: Request) {
  if (surveyCollectionClosed) return json({error:surveyClosedMessage}, 410);
  const body = await readBody(req);
  if (body?.action === 'start') return json(await newForm(), 201);
  if (!body || typeof body.token !== 'string') return json({error:'无效的答卷请求。'},400);
  if (body.action === 'submit') return json({error:'问卷已更新，请刷新页面后继续。已选答案保存在当前浏览器。'},409);
  if (body.action === 'submit-original') return submitOriginal(body.token, body.answers, body.aiUse);
  if (body.action === 'review') return submitReview(body.token, body.review, body.reviews);
  return json({error:'无效的答卷请求。'},400);
}

type SavedForm = {
  receipt: string;
  questions: string;
  answers: string | null;
  review_scope: string | null;
  review_indices: string | null;
  review_submitted: number | null;
};

function completedResult(receipt: string, questions: Drawn[], answers: number[]): Completion {
  let correct = 0;
  let total = 0;
  questions.forEach((question, index) => {
    const marked = question.specialOptions;
    if (!marked?.length) return;
    total++;
    if (marked.includes(answers[index])) correct++;
  });
  return {receipt, score: total ? {correct, total} : null};
}

async function submitOriginal(token: string, answers: unknown, aiUse: unknown) {
  if (!Array.isArray(answers) || answers.length !== originalCount || !answers.every(a => isChoice(a, 4))) {
    return json({error:'请为每道题选择一个选项。'},400);
  }
  if (!isChoice(aiUse, aiUseChoiceCount)) return json({error:'请选择 0 到 10 的 AI 使用频率。若页面没有评分题，请刷新后继续。'},400);
  const db = database();
  const [, lookup] = await db.batch([
    db.prepare("UPDATE forms SET answers=?, submitted=?, ai_use=?, review_scope='overall' WHERE token=? AND submitted IS NULL")
      .bind(JSON.stringify(answers), Date.now(), aiUse, token),
    db.prepare('SELECT receipt, questions, answers, review_scope, review_indices, review_submitted FROM forms WHERE token=?').bind(token),
  ]);
  const row = lookup.results[0] as SavedForm | undefined;
  if (!row) return json({error:'答卷不存在。'},404);
  const questions = (JSON.parse(row.questions) as Drawn[]).map(normalizeQuestion);
  const selected: number[] = JSON.parse(row.answers ?? '[]');
  const indices: number[] = row.review_indices ? JSON.parse(row.review_indices) : [];
  const reviewComplete = row.review_submitted !== null || (row.review_scope !== 'overall' && !indices.length);
  const response = reviewComplete ? completedResult(row.receipt, questions, selected) : {receipt: row.receipt};
  const result: OriginalSubmission = row.review_scope === 'overall'
    ? {...response, scope: 'overall', reviewComplete,
      review: reviewComplete ? [] : questions.map((question, index) => ({index, question: publicQuestion(question), selected: selected[index]}))}
    : {...response, scope: 'individual', reviewComplete,
      review: reviewComplete ? [] : indices.map(index => ({index, question: publicQuestion(questions[index])}))};
  return json(result);
}

function readAnswer(value: unknown): OverallAnswer | null {
  if (!value || typeof value !== 'object') return null;
  const {focus, reason, other} = value as Record<string, unknown>;
  if (!isChoice(focus, focusOptions.length) || !isChoice(reason, reasonOptions.length)) return null;
  if (reason === otherReason && other !== undefined && (typeof other !== 'string' || other.trim().length > maxOtherLength)) return null;
  return {focus, reason, other: reason === otherReason && typeof other === 'string' ? other.trim() : ''};
}

async function submitReview(token: string, overall: unknown, individual: unknown) {
  const db = database();
  const row = await db.prepare('SELECT receipt, questions, answers, review_scope, review_indices, review_submitted FROM forms WHERE token=?')
    .bind(token).first<SavedForm>();
  if (!row) return json({error:'答卷不存在。'},404);
  const complete = () => json(completedResult(row.receipt,
    (JSON.parse(row.questions) as Drawn[]).map(normalizeQuestion), JSON.parse(row.answers ?? '[]')));
  if (row.review_submitted !== null) return complete();

  let answers: OverallAnswer | ReviewAnswer[];
  if (row.review_scope === 'overall') {
    const answer = readAnswer(overall);
    if (!answer) return invalidReview();
    answers = answer;
  } else if (row.review_indices) {
    const indices: number[] = JSON.parse(row.review_indices);
    if (!Array.isArray(individual) || individual.length !== indices.length) return invalidReview();
    answers = [];
    for (const [position, index] of indices.entries()) {
      const item = individual[position];
      const answer = readAnswer(item);
      if (!answer || item.index !== index) return invalidReview();
      answers.push({index, ...answer});
    }
  } else {
    return json({error:'请先提交八道原题和 AI 使用频率。'},409);
  }
  await db.prepare('UPDATE forms SET review_answers=?, review_submitted=? WHERE token=? AND review_submitted IS NULL')
    .bind(JSON.stringify(answers), Date.now(), token).run();
  return complete();
}

const invalidReview = () => json({error:'请为每个追问选择一项，补充说明限 120 字。'},400);
