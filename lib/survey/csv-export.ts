import {letters, normalizeQuestion, type Drawn} from './banks';
import {focusOptions, isChoice, originalCount, reasonOptions, type OverallAnswer, type ReviewAnswer} from './follow-up';

export type ExportRecord = {
  receipt: string;
  submitted: number;
  questions: string;
  answers: string;
  aiUse: number | null;
  reviewScope: string | null;
  reviewAnswers: string | null;
  reviewSubmitted: number | null;
};

type Cell = string | number | null | undefined;

const questionHeaders = ['题库', '题号', '题干', '所选选项', '所选文本', '是否答对'];
const headers = [
  '答卷编号', '原题提交时间（北京时间）', 'AI 使用频率（0–10）', '答对题数', '可计分题数',
  '追问提交时间（北京时间）', '整卷追问·最看重的地方', '整卷追问·影响选择的原因', '整卷追问·其他说明',
  '历史逐题追问（JSON）',
  ...Array.from({length: originalCount}, (_, index) => questionHeaders.map(label => `第 ${index + 1} 题·${label}`)).flat(),
];

const beijingTime = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Shanghai',
});

function csvLine(cells: Cell[]) {
  return cells.map(value => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return String(value);
    // Text from respondents and imported banks must stay text in spreadsheet apps.
    const text = /^(?:[\t\r\n]|\s*[=+@\-＝＋＠－])/u.test(value) ? "'" + value : value;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',');
}

function recordCells(record: ExportRecord): Cell[] {
  const questions = (JSON.parse(record.questions) as Drawn[]).map(normalizeQuestion);
  const answers: number[] = JSON.parse(record.answers);
  let correct = 0;
  let scored = 0;
  const original = Array.from({length: originalCount}, (_, index): Cell[] => {
    const q = questions[index];
    if (!q) return questionHeaders.map(() => null);
    const choice = answers[index];
    const marked = q.specialOptions;
    const hasAnswer = isChoice(choice, q.options.length);
    const right = hasAnswer && marked?.length ? Number(marked.includes(choice)) : null;
    if (right !== null) {
      correct += right;
      scored++;
    }
    return [q.slot, q.id, q.stem, hasAnswer ? letters[choice] : null, hasAnswer ? q.options[choice] : null, right];
  }).flat();

  const review = record.reviewAnswers ? JSON.parse(record.reviewAnswers) as OverallAnswer | ReviewAnswer[] : null;
  const overall = review && !Array.isArray(review) && record.reviewScope === 'overall' ? review : null;
  const individual = Array.isArray(review) ? JSON.stringify(review.map(answer => ({
    题目序号: answer.index + 1,
    最看重的地方: focusOptions[answer.focus],
    影响选择的原因: reasonOptions[answer.reason],
    其他说明: answer.other,
  }))) : null;
  return [
    record.receipt, beijingTime.format(record.submitted), record.aiUse, scored ? correct : null, scored,
    record.reviewSubmitted === null ? null : beijingTime.format(record.reviewSubmitted),
    overall && focusOptions[overall.focus], overall && reasonOptions[overall.reason], overall?.other, individual,
    ...original,
  ];
}

export function surveyCsv(records: ExportRecord[]) {
  return '\uFEFF' + [csvLine(headers), ...records.map(record => csvLine(recordCells(record)))].join('\r\n') + '\r\n';
}
