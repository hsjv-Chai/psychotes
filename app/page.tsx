'use client';
import {useEffect, useRef, useState} from 'react';
import {letters, normalizeQuestion, publicQuestion, type Drawn, type Mode} from '../lib/survey/banks';
import {request} from '../lib/survey/client';

type Form = {token:string;mode:Mode;questions:Drawn[]};
type Draft = Form & {answers:(number|null)[];step:number};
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
      if (stored?.questions?.length === 8 && stored.answers?.length === 8 && Number.isInteger(stored.step) && stored.step>=0 && stored.step<8) {
        const questions = (stored.questions as Drawn[]).map(q => publicQuestion(normalizeQuestion(q)));
        const restored = {...stored, questions};
        setDraft(restored);
        localStorage.setItem(draftKey,JSON.stringify(restored));
      }
    } catch {warn(true);}
    request<{mode:Mode}>('/api/survey').then(r=>setMode(r.mode)).catch(()=>setError('暂时无法获取问卷状态，可点击开始填写重试。'));
  },[]);
  useEffect(()=>{ if(draft) heading.current?.focus(); },[draft?.step, draft?.token]);
  function save(next:Draft) {
    setDraft(next);
    try {localStorage.setItem(draftKey,JSON.stringify(next));} catch {warn(true);}
  }
  async function start() {
    if (lock.current) return;
    lock.current=true; setBusy(true); setError('');
    try {
      const form = await request<Form>('/api/survey',{action:'start'});
      setMode(form.mode); setReceipt(''); save({...form,step:0,answers:Array(8).fill(null)});
    } catch(e){setError((e as Error).message);}
    finally {lock.current=false; setBusy(false);}
  }
  async function submit() {
    if (!draft || lock.current) return;
    if (draft.answers.some(a=>a===null)) {setError('请先答完全部八题。');return;}
    lock.current=true;setBusy(true);setError('');
    try {
      const result = await request<{receipt:string}>('/api/survey',{action:'submit',token:draft.token,answers:draft.answers});
      setMode(draft.mode);setReceipt(result.receipt);setDraft(null);
      try {localStorage.removeItem(draftKey);} catch {warn(true);}
    } catch(e){setError((e as Error).message);}
    finally {lock.current=false;setBusy(false);}
  }
  const q = draft?.questions[draft.step];
  const notice = error && <p className="notice" role="alert">{error}</p>;
  return <><main className="survey">
    {draft && q ? <section className="question-sheet">
      <div className="row spread"><span className="badge">{modeLabel(draft.mode)}</span><span className="metadata">第 {draft.step+1} 题 / 共 8 题</span></div>
      <div className="segments" aria-hidden="true">{draft.answers.map((a,i)=><i key={i} className={i===draft.step?'now':a!==null?'filled':''}/>)}</div>
      <div className="kicker">{q.bank} · 单选</div><h1 className="prompt" id="prompt" tabIndex={-1} ref={heading}>{q.stem}</h1>
      <fieldset aria-labelledby="prompt" disabled={busy}>{q.options.map((opt,i)=><label className={'option '+(draft.answers[draft.step]===i?'selected':'')} key={i}>
        <input type="radio" name="answer" checked={draft.answers[draft.step]===i} onChange={()=>{const answers=[...draft.answers];answers[draft.step]=i;save({...draft,answers});}}/><b>{letters[i]}</b><span>{opt}</span>
      </label>)}</fieldset>
      {notice}{storageWarning && <p role="status">当前浏览器无法保存进度，请在本页完成填写。</p>}
      <div className="row spread controls"><button className="secondary" disabled={!draft.step || busy} onClick={()=>save({...draft,step:draft.step-1})}>上一题</button><button className="primary" disabled={draft.answers[draft.step]===null || busy} onClick={()=>draft.step===7 ? submit() : save({...draft,step:draft.step+1})}>{draft.step===7 ? busy?'正在提交…':'提交答卷':'下一题'}</button></div>
    </section> : receipt ? <section className="question-sheet success"><span className="badge">{modeLabel(mode || 'demo')}</span><h1>答卷已提交</h1><p>八个回答已保存。感谢你的参与。</p><div className="receipt"><small>匿名答卷编号</small><code>{receipt}</code></div><button className="secondary" onClick={()=>location.assign('/')}>返回首页</button></section> : <>
      <section className="intro"><div className="intro-copy">
        <span className="badge">{mode ? modeLabel(mode) : '匿名问卷'}</span>
        <h1>心行问卷</h1><p>从八个题库中各抽一题。跟随自己的实际情况，选出最贴近你的回答。</p>
        <div className="facts"><span><b>8</b> 道单选题</span><span>匿名填写</span></div>
        <button className="primary" disabled={busy} onClick={start}>{busy?'正在抽题…':'开始填写'}</button>{notice}
      </div><Print/></section>
      <section className="guide"><h2>填写须知</h2><div className="guides">
        <article><div className="guide-icon">◉</div><h3>每题选一项</h3><p>八题全部答完后统一提交，提交前可以返回修改。</p></article>
        <article><div className="guide-icon">◷</div><h3>随时接着填</h3><p>进度保存在当前浏览器，重新打开即可继续。</p></article>
        <article><div className="guide-icon">◇</div><h3>匿名提交</h3><p>无需姓名或账号，提交后会获得专属答卷编号。</p></article>
      </div></section></>}
  </main><footer><span>心行问卷</span><a href="/admin">管理后台</a></footer></>;
}
