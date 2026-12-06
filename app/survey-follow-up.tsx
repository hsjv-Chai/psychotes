import type {Ref} from 'react';
import {aiUseChoiceCount, focusOptions, maxOtherLength, otherReason, reasonOptions, type AnsweredItem, type ReviewItem} from '../lib/survey/follow-up';
import QuestionDialogue from './question-dialogue';
import {letters} from '../lib/survey/banks';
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
    <h1 className="follow-up-title" id="ai-rating" tabIndex={-1} ref={heading}>你最近使用 AI 的频率如何？</h1>
    <p className="metadata" id="ai-scale">0 表示几乎不用，10 表示非常频繁。</p>
    <fieldset className="rating-scale" aria-labelledby="ai-rating" aria-describedby="ai-scale" disabled={disabled}>
      {Array.from({length: aiUseChoiceCount}, (_, score) => (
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
  item?: ReviewItem;
  items?: AnsweredItem[];
  response: ReviewResponse;
  disabled: boolean;
  onChange: (response: ReviewResponse) => void;
};

export function ReviewQuestions({heading, item, items, response, disabled, onChange}: ReviewProps) {
  return <>
    <h1 className="follow-up-title" tabIndex={-1} ref={heading}>{items ? '回看你的八道回答' : '回看原题'}</h1>
    {items && <>
      <p>每题已标出你的选择。回看后，请在页面下方回答两个问题。</p>
      {items.map(({index, question, selected}) => <article className="answer-recap" key={index}>
        <h2>第 {index + 1} 题 · {question.bank}</h2>
        <QuestionDialogue question={question} selected={selected} title="情境与对话" review/>
        <ol className="recap-options">{question.options.map((option, i) =>
          <li key={i} className={i === selected ? 'picked' : undefined}>
            <b>{letters[i]}.</b> {option}{i === selected && <small>你的选择</small>}
          </li>)}</ol>
      </article>)}
    </>}
    {item && <>
      <p>请回想第一次作答时，你是怎么选的。你可以选择说不清或记不清。</p>
      <div className="review-original">
        <h2 className="question-stem">{item.question.stem}</h2>
        <ol type="A">{item.question.options.map((option, index) => <li key={index}>{option}</li>)}</ol>
      </div>
    </>}
    <h2 className="review-heading" id="review-focus">{items ? '回想刚才八题，做决定时你最看重的是哪里？' : '当时做决定时，你最看重的是哪里？'}</h2>
    <QuestionOptions options={focusOptions} selected={response.focus} labelledBy="review-focus" disabled={disabled}
      onSelect={focus => onChange({...response, focus})}/>
    <h2 className="review-heading" id="review-reason">{items ? '它影响你选择的主要原因是什么？' : '它之所以影响你的选择，最主要是因为什么？'}</h2>
    <QuestionOptions options={reasonOptions} selected={response.reason} labelledBy="review-reason" disabled={disabled}
      onSelect={reason => onChange({...response, reason})}/>
    {response.reason === otherReason && <label className="review-other">
      补充说明（选填）
      <textarea rows={2} maxLength={maxOtherLength} value={response.other} disabled={disabled}
        onChange={event => onChange({...response, other: event.target.value})}/>
    </label>}
  </>;
}
