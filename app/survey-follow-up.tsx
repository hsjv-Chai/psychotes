import type {Ref} from 'react';
import {focusOptions, maxOtherLength, otherReason, reasonOptions, type ReviewItem} from '../lib/survey/follow-up';
import QuestionOptions from './question-options';

export type ReviewResponse = {focus: number | null; reason: number | null; other: string};

type RatingProps = {
  heading: Ref<HTMLHeadingElement>;
  value: number | null;
  disabled: boolean;
  onSelect: (value: number) => void;
};

export function AIRating({heading, value, disabled, onSelect}: RatingProps) {
  return <>
    <h1 className="follow-up-title" id="ai-rating" tabIndex={-1} ref={heading}>请给你使用 AI 的强度打分</h1>
    <p className="metadata" id="ai-scale">从 0 到 10，使用强度从弱到强。</p>
    <fieldset className="rating-scale" aria-labelledby="ai-rating" aria-describedby="ai-scale" disabled={disabled}>
      {Array.from({length: 11}, (_, score) => (
        <label key={score}>
          <input type="radio" name="ai-use" checked={value === score} onChange={() => onSelect(score)}/>
          <span>{score}</span>
        </label>
      ))}
    </fieldset>
  </>;
}

type ReviewProps = {
  heading: Ref<HTMLHeadingElement>;
  item: ReviewItem;
  response: ReviewResponse;
  disabled: boolean;
  onChange: (response: ReviewResponse) => void;
};

export function ReviewQuestions({heading, item, response, disabled, onChange}: ReviewProps) {
  return <>
    <h1 className="follow-up-title" tabIndex={-1} ref={heading}>回看原题</h1>
    <p>下面会重新出现你答过的几题。请回想第一次作答时，你是怎么选的。你可以选择说不清或记不清。</p>
    <div className="review-original">
      <h2 className="question-stem">{item.question.stem}</h2>
      <ol type="A">{item.question.options.map((option, index) => <li key={index}>{option}</li>)}</ol>
    </div>
    <h2 className="review-heading" id="review-focus">1. 当时做决定时，你最看重的是哪里？</h2>
    <QuestionOptions options={focusOptions} selected={response.focus} labelledBy="review-focus" disabled={disabled}
      onSelect={focus => onChange({...response, focus})}/>
    <h2 className="review-heading" id="review-reason">2. 它之所以影响你的选择，最主要是因为什么？</h2>
    <QuestionOptions options={reasonOptions} selected={response.reason} labelledBy="review-reason" disabled={disabled}
      onSelect={reason => onChange({...response, reason})}/>
    {response.reason === otherReason && <label className="review-other">
      补充说明（选填）
      <textarea rows={2} maxLength={maxOtherLength} value={response.other} disabled={disabled}
        onChange={event => onChange({...response, other: event.target.value})}/>
    </label>}
  </>;
}
