'use client';
import {surveyPath} from '../lib/survey/paths';
import {useEffect, useRef, useState} from 'react';
import {normalizeQuestion, publicQuestion, type Drawn, type Mode} from '../lib/survey/banks';
import {request} from '../lib/survey/client';
import {surveyCollectionClosed, surveyClosedMessage} from '../lib/survey/collection';
import {aiUseChoiceCount, isChoice, originalCount, reviewCount, type AnsweredItem, type Completion, type OriginalSubmission, type ReviewItem} from '../lib/survey/follow-up';
import QuestionDialogue from './question-dialogue';
import {AIRating, ReviewQuestions, type ReviewResponse} from './survey-follow-up';

type Form = {token: string; mode: Mode; questions: Drawn[]};
type OriginalDraft = Form & {phase: 'original'; answers: (number | null)[]; aiUse: number | null; step: number};
type ReviewDraft = {phase: 'review'; token: string; mode: Mode; items: ReviewItem[]; responses: ReviewResponse[]; step: number};
type OverallDraft = {phase: 'overall'; token: string; mode: Mode; items: AnsweredItem[]; response: ReviewResponse};
type Draft = OriginalDraft | ReviewDraft | OverallDraft;
const emptyResponse = (): ReviewResponse => ({focus: null, reason: null, other: ''});
const description = '每道原题有四个选项，三个由 AI 生成，一个由人类撰写。请选择你认为最像人类语言的选项。';
const draftKey = 'xinxing.form.v1';
const percent = new Intl.NumberFormat('zh-CN', {style: 'percent', maximumFractionDigits: 1});
const modeLabel = (mode:Mode) => mode === 'demo' ? '示例问卷' : '正式问卷';

function Print() {
  return <div className="print" aria-hidden="true"><div className="bloom">
    {Array.from({length:8},(_,n)=><div key={n} className="petal" style={{transform:`rotate(${n*45}deg)`}}><i/></div>)}<b/>
  </div></div>;
}

function restoreDraft(stored: Draft | null): Draft | null {
  if (stored?.phase === 'overall' && stored.items?.length === originalCount && stored.response) {
    return stored;
  } else if (stored?.phase === 'review' && stored.items?.length === reviewCount && stored.responses?.length === reviewCount
    && isChoice(stored.step, reviewCount)) {
    return stored;
  } else if (stored && 'questions' in stored && stored.questions?.length === originalCount && stored.answers?.length === originalCount
    && isChoice(stored.step, originalCount + 1)) {
    const questions = (stored.questions as Drawn[]).map(q => publicQuestion(normalizeQuestion(q)));
    return {...stored, phase: 'original', questions,
      aiUse: isChoice(stored.aiUse, aiUseChoiceCount) ? stored.aiUse : null};
  }
  return null;
}

export default function Survey() {
  return <><main className="survey">
    {surveyCollectionClosed ? <section className="question-sheet success">
      <h1>问卷</h1>
      <p>{surveyClosedMessage}</p>
    </section> : <SurveyForm/>}
  </main><footer><span>问卷</span><a href={surveyPath('/admin')}>管理后台</a></footer></>;
}

function SurveyForm() {
  const [draft,setDraft] = useState<Draft|null>(null);
  const [mode,setMode] = useState<Mode|null>(null);
  const [completion,setCompletion] = useState<Completion | null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [storageWarning,warn] = useState(false);
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const instructions = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    try {
      const stored = JSON.parse(localStorage.getItem(draftKey) || 'null');
      // Hydrate a browser-only draft after the server-rendered first frame.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft(restoreDraft(stored));
    } catch {warn(true);}
    request<{mode:Mode}>('/api/survey').then(r=>setMode(r.mode)).catch(()=>setError('暂时无法获取问卷状态，可点击开始填写重试。'));
  },[]);
  const step = draft && 'step' in draft ? draft.step : null;
  useEffect(()=>{ heading.current?.focus(); },[draft?.phase, step, draft?.token, completion]);
  function save(next:Draft) {
    setDraft(next);
    try {localStorage.setItem(draftKey,JSON.stringify(next));} catch {warn(true);}
  }
  async function start() {
    if (lock.current) return;
    lock.current=true; setBusy(true); setError('');
    try {
      const form = await request<Form>('/api/survey',{action:'start'});
      setMode(form.mode); setCompletion(null);
      save({...form, phase: 'original', step: 0, answers: Array(originalCount).fill(null), aiUse: null});
    } catch(e){setError((e as Error).message);}
    finally {lock.current=false; setBusy(false);}
  }
  function finish(result: Completion, mode: Mode) {
    setMode(mode); setCompletion(result); setDraft(null);
    try {localStorage.removeItem(draftKey);} catch {warn(true);}
  }
  async function submitOriginal(draft: OriginalDraft) {
    if (lock.current || draft.aiUse === null) return;
    const unanswered = draft.answers.indexOf(null);
    if (unanswered !== -1) {
      save({...draft, step: unanswered});
      setError('请先答完全部八题。');
      return;
    }
    lock.current=true;setBusy(true);setError('');
    try {
      const result = await request<OriginalSubmission>('/api/survey',
        {action: 'submit-original', token: draft.token, answers: draft.answers, aiUse: draft.aiUse});
      if (result.reviewComplete) {
        finish({receipt: result.receipt, score: result.score ?? null}, draft.mode);
      } else if (result.scope === 'overall') {
        save({phase: 'overall', token: draft.token, mode: draft.mode, items: result.review, response: emptyResponse()});
      } else {
        save({phase: 'review', token: draft.token, mode: draft.mode, items: result.review, step: 0,
          responses: result.review.map(emptyResponse)});
      }
    } catch(e){setError((e as Error).message);}
    finally {lock.current=false;setBusy(false);}
  }

  async function submitReview(draft: ReviewDraft | OverallDraft) {
    if (lock.current) return;
    const responses = draft.phase === 'overall' ? [draft.response] : draft.responses;
    const incomplete = responses.findIndex(answer => answer.focus === null || answer.reason === null);
    if (incomplete !== -1) {
      if (draft.phase === 'review') save({...draft, step: incomplete});
      setError('请为两个追问各选一项。');
      return;
    }
    lock.current=true;setBusy(true);setError('');
    try {
      const payload = draft.phase === 'overall' ? {review: draft.response}
        : {reviews: draft.items.map(({index}, position) => ({index, ...draft.responses[position]}))};
      const result = await request<Completion>('/api/survey', {action: 'review', token: draft.token, ...payload});
      finish(result, draft.mode);
    } catch(e){setError((e as Error).message);}
    finally {lock.current=false;setBusy(false);}
  }

  const notice = <>{error && <p className="notice" role="alert">{error}</p>}
    {storageWarning && <p role="status">当前浏览器无法保存进度，请在本页完成填写。</p>}</>;
  const original = draft?.phase === 'original' ? draft : null;
  const overall = draft?.phase === 'overall' ? draft : null;
  const q = original?.questions[original.step];
  const review = draft?.phase === 'review' ? draft : null;
  return <>
    {original && q ? <section className="question-sheet">
      <div className="row spread"><span className="badge">{modeLabel(original.mode)}</span><span className="metadata">第 {original.step+1} 题 / 共 {originalCount} 题</span></div>
      <div className="segments" aria-hidden="true">{original.answers.map((a,i)=><i key={i} className={i===original.step?'now':a!==null?'filled':''}/>)}</div>
      <div className="kicker">{q.bank} · 单选</div>
      <QuestionDialogue key={original.step} question={q} selected={original.answers[original.step]} id="prompt" heading={heading} title="情境与对话" disabled={busy}
        onSelect={index=>{const answers=[...original.answers];answers[original.step]=index;save({...original,answers});}}/>
      {notice}
      <div className="row spread controls"><button className="secondary" disabled={!original.step || busy} onClick={()=>save({...original,step:original.step-1})}>上一题</button><button className="primary" disabled={original.answers[original.step]===null || busy} onClick={()=>save({...original,step:original.step+1})}>下一题</button></div>
    </section> : original ? <section className="question-sheet">
      <div className="row spread"><span className="badge">{modeLabel(original.mode)}</span><span className="metadata">追问 1 / 2</span></div>
      <AIRating heading={heading} value={original.aiUse} disabled={busy} onSelect={aiUse => save({...original, aiUse})}/>
      {notice}
      <div className="row spread controls">
        <button className="secondary" disabled={busy} onClick={() => save({...original, step: originalCount - 1})}>返回第八题</button>
        <button className="primary" disabled={original.aiUse === null || busy} onClick={() => submitOriginal(original)}>
          {busy ? '正在提交…' : '提交原题并回看'}
        </button>
      </div>
    </section> : overall ? <section className="question-sheet">
      <ReviewQuestions heading={heading} items={overall.items} response={overall.response} disabled={busy}
        onChange={response => save({...overall, response})}/>
      {notice}
      <button className="primary controls" disabled={busy || overall.response.focus === null || overall.response.reason === null}
        onClick={() => submitReview(overall)}>{busy ? '正在提交…' : '提交答卷'}</button>
    </section> : review ? <section className="question-sheet">
      <div className="row spread"><span className="badge">追问 2 / 2</span><span className="metadata">回看 {review.step + 1} / {reviewCount}</span></div>
      <ReviewQuestions heading={heading} item={review.items[review.step]} response={review.responses[review.step]} disabled={busy}
        onChange={response => save({...review, responses: review.responses.map((value, index) => index === review.step ? response : value)})}/>
      {notice}
      <div className="row spread controls">
        <button className="secondary" disabled={review.step === 0 || busy} onClick={() => save({...review, step: review.step - 1})}>上一道回看</button>
        <button className="primary" disabled={busy || review.responses[review.step].focus === null || review.responses[review.step].reason === null}
          onClick={() => review.step === reviewCount - 1 ? submitReview(review) : save({...review, step: review.step + 1})}>
          {review.step === reviewCount - 1 ? busy ? '正在提交…' : '提交回看' : '下一道回看'}
        </button>
      </div>
    </section> : completion ? <section className="question-sheet success">
      <span className="badge">{modeLabel(mode || 'demo')}</span>
      <h1 ref={heading} tabIndex={-1}>答卷已提交</h1>
      {completion.score ? <p className="score">正确率 <strong>{percent.format(completion.score.correct / completion.score.total)}</strong>
        <span>答对 {completion.score.correct} / {completion.score.total} 题</span>
      </p> : <p>本份问卷没有标记正确选项的题目。</p>}
      <div className="receipt"><small>匿名答卷编号</small><code>{completion.receipt}</code></div>
      <button className="secondary" onClick={() => setCompletion(null)}>返回首页</button>
    </section> : <>
      <section className="intro"><div className="intro-copy">
        <span className="badge">{mode ? modeLabel(mode) : '匿名问卷'}</span>
        <h1>问卷</h1><p>{description}</p>
        {mode === 'demo' && <p className="metadata">示例题仅用于演示填写流程。</p>}
        <div className="facts"><span><b>8</b> 道单选题</span><span>匿名填写</span></div>
        <button className="primary" disabled={busy} aria-haspopup="dialog"
          onClick={() => instructions.current?.showModal()}>{busy?'正在抽题…':'开始填写'}</button>{notice}
        <dialog className="survey-instructions" ref={instructions} aria-labelledby="instructions-title" aria-describedby="instructions-description">
          <h2 id="instructions-title">作答说明</h2>
          <p id="instructions-description">{description}</p>
          <div className="row instructions-actions">
            <button type="button" className="secondary" onClick={() => instructions.current?.close()}>返回</button>
            <button type="button" className="primary" onClick={() => {
              instructions.current?.close();
              void start();
            }}>进入第一题</button>
          </div>
        </dialog>
      </div><Print/></section>
      <section className="guide"><h2>填写须知</h2><div className="guides">
        <article><div className="guide-icon">◉</div><h3>每题选一项</h3><p>答完八道原题后先选择 AI 使用频率。提交原题后，回看全部八道回答，再回答两个关于选择依据的问题。</p></article>
        <article><div className="guide-icon">◷</div><h3>随时接着填</h3><p>进度保存在当前浏览器，重新打开即可继续。</p></article>
        <article><div className="guide-icon">◇</div><h3>匿名提交</h3><p>无需姓名或账号，提交后会获得专属答卷编号。</p></article>
      </div></section></>}
  </>;
}
