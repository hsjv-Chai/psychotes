'use client';
import {useEffect, useRef, useState} from 'react';
import {normalizeQuestion, publicQuestion, type Drawn, type Mode} from '../lib/survey/banks';
import {request} from '../lib/survey/client';
import {isChoice, originalCount, reviewCount, type OriginalSubmission, type ReviewItem} from '../lib/survey/follow-up';
import QuestionOptions from './question-options';
import {AIRating, ReviewQuestions, type ReviewResponse} from './survey-follow-up';

type Form = {token: string; mode: Mode; questions: Drawn[]};
type OriginalDraft = Form & {phase: 'original'; answers: (number | null)[]; aiUse: number | null; step: number};
type ReviewDraft = {phase: 'review'; token: string; mode: Mode; items: ReviewItem[]; responses: ReviewResponse[]; step: number};
type Draft = OriginalDraft | ReviewDraft;
const draftKey = 'xinxing.form.v1';
const modeLabel = (mode:Mode) => mode === 'demo' ? '示例问卷' : '正式问卷';

function Print() {
  return <div className="print" aria-hidden="true"><div className="bloom">
    {Array.from({length:8},(_,n)=><div key={n} className="petal" style={{transform:`rotate(${n*45}deg)`}}><i/></div>)}<b/>
  </div></div>;
}

export default function Survey() {
  const [draft,setDraft] = useState<Draft|null>(null);
  const [mode,setMode] = useState<Mode|null>(null);
  const [receipt,setReceipt] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [storageWarning,warn] = useState(false);
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    try {
      const stored = JSON.parse(localStorage.getItem(draftKey) || 'null');
      if (stored?.phase === 'review' && stored.items?.length === reviewCount && stored.responses?.length === reviewCount
        && isChoice(stored.step, reviewCount)) {
        setDraft(stored);
      } else if (stored?.questions?.length === originalCount && stored.answers?.length === originalCount
        && isChoice(stored.step, originalCount + 1)) {
        const questions = (stored.questions as Drawn[]).map(q => publicQuestion(normalizeQuestion(q)));
        const restored: OriginalDraft = {...stored, phase: 'original', questions,
          aiUse: isChoice(stored.aiUse, 11) ? stored.aiUse : null};
        setDraft(restored);
        localStorage.setItem(draftKey,JSON.stringify(restored));
      }
    } catch {warn(true);}
    request<{mode:Mode}>('/api/survey').then(r=>setMode(r.mode)).catch(()=>setError('暂时无法获取问卷状态，可点击开始填写重试。'));
  },[]);
  useEffect(()=>{ heading.current?.focus(); },[draft?.phase, draft?.step, draft?.token, receipt]);
  function save(next:Draft) {
    setDraft(next);
    try {localStorage.setItem(draftKey,JSON.stringify(next));} catch {warn(true);}
  }
  async function start() {
    if (lock.current) return;
    lock.current=true; setBusy(true); setError('');
    try {
      const form = await request<Form>('/api/survey',{action:'start'});
      setMode(form.mode); setReceipt('');
      save({...form, phase: 'original', step: 0, answers: Array(originalCount).fill(null), aiUse: null});
    } catch(e){setError((e as Error).message);}
    finally {lock.current=false; setBusy(false);}
  }
  function finish(receipt: string, mode: Mode) {
    setMode(mode); setReceipt(receipt); setDraft(null);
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
        {action: 'submit', token: draft.token, answers: draft.answers, aiUse: draft.aiUse});
      if (result.reviewComplete) {
        finish(result.receipt, draft.mode);
      } else {
        save({phase: 'review', token: draft.token, mode: draft.mode, items: result.review, step: 0,
          responses: result.review.map(() => ({focus: null, reason: null, other: ''}))});
      }
    } catch(e){setError((e as Error).message);}
    finally {lock.current=false;setBusy(false);}
  }

  async function submitReview(draft: ReviewDraft) {
    if (lock.current) return;
    const incomplete = draft.responses.findIndex(answer => answer.focus === null || answer.reason === null);
    if (incomplete !== -1) {
      save({...draft, step: incomplete});
      setError('请完成两题的回看追问。');
      return;
    }
    lock.current=true;setBusy(true);setError('');
    try {
      const reviews = draft.items.map(({index}, position) => ({index, ...draft.responses[position]}));
      const result = await request<{receipt: string}>('/api/survey', {action: 'review', token: draft.token, reviews});
      finish(result.receipt, draft.mode);
    } catch(e){setError((e as Error).message);}
    finally {lock.current=false;setBusy(false);}
  }

  const notice = <>{error && <p className="notice" role="alert">{error}</p>}
    {storageWarning && <p role="status">当前浏览器无法保存进度，请在本页完成填写。</p>}</>;
  const original = draft?.phase === 'original' ? draft : null;
  const q = original?.questions[original.step];
  const review = draft?.phase === 'review' ? draft : null;
  return <><main className="survey">
    {original && q ? <section className="question-sheet">
      <div className="row spread"><span className="badge">{modeLabel(original.mode)}</span><span className="metadata">第 {original.step+1} 题 / 共 {originalCount} 题</span></div>
      <div className="segments" aria-hidden="true">{original.answers.map((a,i)=><i key={i} className={i===original.step?'now':a!==null?'filled':''}/>)}</div>
      <div className="kicker">{q.bank} · 单选</div><h1 className="prompt question-stem" id="prompt" tabIndex={-1} ref={heading}>{q.stem}</h1>
      <QuestionOptions options={q.options} selected={original.answers[original.step]} labelledBy="prompt" disabled={busy}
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
    </section> : receipt ? <section className="question-sheet success"><span className="badge">{modeLabel(mode || 'demo')}</span><h1 ref={heading} tabIndex={-1}>答卷已提交</h1><p>回答已保存。感谢你的参与。</p><div className="receipt"><small>匿名答卷编号</small><code>{receipt}</code></div><button className="secondary" onClick={()=>location.assign('/')}>返回首页</button></section> : <>
      <section className="intro"><div className="intro-copy">
        <span className="badge">{mode ? modeLabel(mode) : '匿名问卷'}</span>
        <h1>问卷</h1><p>每道原题有四个选项，三个由 AI 生成，一个由人类撰写。请选择你认为最像人类语言的选项。</p>
        {mode === 'demo' && <p className="metadata">示例题仅用于演示填写流程。</p>}
        <div className="facts"><span><b>8</b> 道单选题</span><span>匿名填写</span></div>
        <button className="primary" disabled={busy} onClick={start}>{busy?'正在抽题…':'开始填写'}</button>{notice}
      </div><Print/></section>
      <section className="guide"><h2>填写须知</h2><div className="guides">
        <article><div className="guide-icon">◉</div><h3>每题选一项</h3><p>答完八道原题后先给 AI 使用强度打分。提交后会抽两题回看，原题答案会保存。</p></article>
        <article><div className="guide-icon">◷</div><h3>随时接着填</h3><p>进度保存在当前浏览器，重新打开即可继续。</p></article>
        <article><div className="guide-icon">◇</div><h3>匿名提交</h3><p>无需姓名或账号，提交后会获得专属答卷编号。</p></article>
      </div></section></>}
  </main><footer><span>问卷</span><a href="/admin">管理后台</a></footer></>;
}
