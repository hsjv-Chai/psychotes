'use client';

import {useEffect, useRef, useState} from 'react';
import type {Question} from '../../lib/survey/banks';
import QuestionDialogue from '../question-dialogue';
import QuestionOptions from '../question-options';

type Props = {name: string; slot: number; questions: Question[]};

export default function BankTrial({name, slot, questions}: Props) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const heading = useRef<HTMLHeadingElement>(null);
  const question = questions[step];

  useEffect(() => { heading.current?.focus(); }, [step]);

  return <main className="survey"><section className="question-sheet">
    <div className="row spread">
      <span className="badge">题库 {slot} · 管理员试答</span>
      <a href="/admin">返回题库管理</a>
    </div>
    <p className="metadata">试答结果仅在当前页面保留。</p>
    {question ? <>
      <div className="row spread">
        <span className="kicker">{name}</span>
        <span className="metadata">第 {step + 1} 题 / 共 {questions.length} 题</span>
      </div>
      <QuestionDialogue question={question} selected={answers[step]} id="trial-prompt" heading={heading} title="情境与对话"/>
      <QuestionOptions options={question.options} selected={answers[step]} labelledBy="trial-prompt"
        onSelect={index => setAnswers(previous => previous.map((answer, position) => position === step ? index : answer))}/>
      <div className="row spread controls">
        <button className="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>上一题</button>
        <button className="primary" disabled={answers[step] === null} onClick={() => setStep(step + 1)}>
          {step === questions.length - 1 ? '完成试答' : '下一题'}
        </button>
      </div>
    </> : <div className="success">
      <h1 id="trial-prompt" tabIndex={-1} ref={heading}>已试答 {questions.length} 道题</h1>
      <div className="row controls">
        <button className="secondary" onClick={() => setStep(questions.length - 1)}>返回最后一题</button>
        <button className="primary" onClick={() => {setAnswers(questions.map(() => null));setStep(0);}}>重新试答</button>
      </div>
    </div>}
  </section></main>;
}
