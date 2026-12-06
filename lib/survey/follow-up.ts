import type {Drawn} from './banks';

export const originalCount = 8;
export const aiUseChoiceCount = 11;
export const reviewCount = 2;
export const maxOtherLength = 120;

export const focusOptions = [
  '这句回复本身。',
  '回复之前的情境或对方说的话。',
  '把两处连起来看，比如这句是怎样接对方那句话的。',
  '另一条候选回复，它让我排除了一个选项。',
  '读完的整体印象，说不出具体是哪一处。',
  '当时是猜的。',
  '现在记不清了。',
];

export const reasonOptions = [
  '用词或称呼。（例如，某个词听起来像平时聊天会用的词，或像书面用语。）',
  '说话的节奏。（例如，句子的长短、重复、停顿或标点给我的感觉。）',
  '情绪的表达。（例如，听起来有多急、多高兴或多生气。）',
  '接话的内容。（例如，有没有回答对方的问题，或提到前面事情的具体细节。）',
  '两个人的关系。（例如，换成我跟家人、朋友或陌生人说话，我会在意这样说是否合适。）',
  '我自己有过类似经历，想到自己当时会怎么说。',
  '其他',
  '说不出具体原因。',
];

export const otherReason = 6;

export type ReviewItem = { index: number; question: Drawn };
export type OverallAnswer = {focus: number; reason: number; other: string};
export type ReviewAnswer = OverallAnswer & {index: number};
export type AnsweredItem = ReviewItem & {selected: number};
export type SurveyScore = {correct: number; total: number};
export type Completion = {receipt: string; score: SurveyScore | null};
export type OriginalSubmission = {receipt: string; reviewComplete: boolean; score?: SurveyScore | null} & (
  | {scope: 'overall'; review: AnsweredItem[]}
  | {scope: 'individual'; review: ReviewItem[]}
);

export function isChoice(value: unknown, count: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < count;
}
