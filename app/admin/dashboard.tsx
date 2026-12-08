'use client';
import {surveyPath} from '../../lib/survey/paths';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {request} from '../../lib/survey/client';
import {letters, maxFileBytes, type Question,type Drawn,type Mode} from '../../lib/survey/banks';
import {focusOptions, originalCount, reasonOptions, type OverallAnswer, type ReviewAnswer} from '../../lib/survey/follow-up';
type Slot = {slot:number;name:string;count:number;revision:string};
type Preview = {name:string;questions:Question[]};
type RecordRow = {receipt: string; submitted: number; excluded: number; reviewScope: 'overall' | 'individual' | null; reviewStatus: 'legacy' | 'pending' | 'complete'};
type Detail = Omit<RecordRow, 'reviewStatus'> & {
  questions: Drawn[]; answers: number[]; aiUse: number | null;
  overallAnswer: OverallAnswer | null; reviewIndices: number[]; reviewAnswers: ReviewAnswer[]; reviewSubmitted: number | null;
};
type Stat = {q:Drawn;votes:number[];current:boolean};
const tabs = ['题库管理','答卷记录','选项统计'];
const reviewStatusLabel = {legacy: '旧版答卷', pending: '回看待完成', complete: '回看已提交'};
const scopeLabel = {overall: '整卷追问', individual: '逐题追问'};
const accuracyPercent = new Intl.NumberFormat('zh-CN', {style: 'percent', maximumFractionDigits: 1});
const fmt = (t:number)=> new Date(t).toLocaleString('zh-CN',{hour12:false});
function useData<T>(url:string) {
  const [revision,refresh]=useState(0);
  const [result,setResult]=useState<{url:string; revision:number; data:T|null; err:string} | null>(null);
  useEffect(()=>{
    let active=true;
    request<T>(url).then(data=>{
      if(active) setResult({url, revision, data, err:''});
    }).catch(e=>{
      if(active) setResult({url, revision, data:null, err:e.message});
    });
    return ()=>{active=false;};
  },[url,revision]);
  const current = result?.url === url && result.revision === revision ? result : null;
  return {data:current?.data ?? null,err:current?.err ?? '',reload:()=>refresh(x=>x+1)};
}
function OptionText({question, index}:{question:Question;index:number}) {
  return <>{letters[index]}. {question.options[index]}{question.specialOptions?.includes(index) && <strong className="special-option">特殊标记</strong>}</>;
}
function ErrorBox({error,retry}:{error:string;retry?:()=>void}) {
  return error ? <div className="notice" role="alert">{error} {retry && <button className="secondary" onClick={retry}>重新载入</button>}</div> : null;
}
function Importer({banks,done}:{banks:Slot[];done:()=>void}) {
  const [slot,setSlot]=useState(1);
  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [source,setSource]=useState('');
  const [err,setErr]=useState('');
  const [busy,setBusy]=useState(false);
  const existing=banks.find(b=>b.slot===slot);
  async function inspect() {
    if (!file) return;
    setBusy(true);setErr('');setPreview(null);
    try {
      if (file.size>maxFileBytes) throw Error('文件超过 96 KiB。');
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      setPreview(await request<Preview>('/api/admin',{action:'preview',slot,source:raw}));
      setSource(raw);
    } catch(e){setErr(e instanceof TypeError?'请将文件保存为 UTF-8 编码。':(e as Error).message);}
    finally{setBusy(false);}
  }
  async function apply() {
    setBusy(true);setErr('');
    try {await request('/api/admin',{action:'import',slot,source,revision:existing?.revision});done();}
    catch(e){setErr((e as Error).message);setBusy(false);}
  }
  return <div className="panel stack"><div className="row spread"><h2>导入正式题库</h2><a href={surveyPath('/题库 Markdown 导入规范.md')} download>下载 Markdown 导入规范</a></div>
    <div className="row"><label>目标题库 <select disabled={busy} value={slot} onChange={e=>{setSlot(+e.target.value);setPreview(null);setErr('');}}>{Array.from({length:8},(_,i)=><option key={i} value={i+1}>题库 {i+1}</option>)}</select></label>
    <input type="file" aria-label="题库 Markdown 文件" accept=".md,text/markdown" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);setPreview(null);setErr('');}}/>
    <button className="secondary" disabled={busy || !file} onClick={inspect}>预览文件</button></div>
    {preview && <div><h3>{preview.name} · {preview.questions.length} 题</h3><details><summary>查看题干与选项</summary>{preview.questions.map(q=><p key={q.id}><strong className="question-stem">{q.id}　{q.stem}</strong><br/>{q.options.map((_,i)=><span key={i}><OptionText question={q} index={i}/><br/></span>)}</p>)}</details>
    <p>{existing ? `确认后将替换题库 ${slot} 的全部 ${existing.count} 道题。` : `将写入题库 ${slot}。`}{!existing && banks.length===7 && '本次导入成功后，首页将开放正式问卷。'}</p>
    <button className="primary" disabled={busy} onClick={apply}>确认导入</button></div>}<ErrorBox error={err}/></div>;
}
function Records({mode}:{mode:Mode}) {
  const [page,setPage]=useState(0);
  const [receipt,setReceipt]=useState('');
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const {data,err,reload}=useData<{records:RecordRow[];more:boolean}>(`/api/admin?tab=records&mode=${mode}&page=${page}`);
  async function downloadRecords() {
    setDownloading(true);
    setDownloadError('');
    try {
      const response = await fetch(surveyPath(`/api/admin?tab=export&mode=${mode}`));
      if (!response.ok || !response.headers.get('content-type')?.startsWith('text/csv')) {
        throw new Error('下载失败，请确认管理员登录状态后重试。');
      }
      const link = document.createElement('a');
      const url = URL.createObjectURL(await response.blob());
      link.href = url;
      link.download = `psychotes-${mode}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setDownloadError((error as Error).message);
    } finally {
      setDownloading(false);
    }
  }

  if (receipt) return <RecordDetail mode={mode} receipt={receipt} back={() => setReceipt('')} onExclusionChange={reload}/>;
  return <section className="panel">
    <div className="row spread">
      <h2>已提交答卷</h2>
      <button className="secondary" type="button" onClick={downloadRecords} disabled={downloading}>
        {downloading ? '正在导出…' : '下载有效答卷 CSV'}
      </button>
    </div>
    <ErrorBox error={downloadError}/>
    <ErrorBox error={err} retry={reload}/>
    {data ? <>
      {!data.records.length && <p>暂无已提交的答卷。</p>}
      {data.records.map(row => <button key={row.receipt} className="record row spread" onClick={() => setReceipt(row.receipt)}>
        <code>{row.receipt}</code>
        <span className="row">
          {!!row.excluded && <small className="record-flag">问题卷</small>}
          <small>{row.reviewScope && scopeLabel[row.reviewScope] + ' · '}{reviewStatusLabel[row.reviewStatus]}</small>
          <span>{fmt(row.submitted)}</span>
        </span>
      </button>)}
      <div className="row controls">
        <button className="secondary" disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
        第 {page + 1} 页
        <button className="secondary" disabled={!data.more} onClick={() => setPage(page + 1)}>下一页</button>
      </div>
    </> : !err && '正在载入…'}
  </section>;
}
function RecordDetail({mode, receipt, back, onExclusionChange}: {
  mode: Mode; receipt: string; back: () => void; onExclusionChange: () => void;
}) {
  const {data,err,reload}=useData<Detail>(`/api/admin?tab=detail&mode=${mode}&receipt=${receipt}`);
  const [savedExclusion, setSavedExclusion] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const excluded = savedExclusion ?? Boolean(data?.excluded);

  async function toggleExclusion() {
    setSaving(true);
    setSaveError('');
    try {
      const result = await request<{excluded: boolean}>('/api/admin',
        {action: 'set-record-exclusion', mode, receipt, excluded: !excluded});
      setSavedExclusion(result.excluded);
      onExclusionChange();
    } catch (error) {
      setSaveError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return <section className="panel">
    <button className="secondary" onClick={back}>返回答卷列表</button>
    <h2>答卷详情</h2><code>{receipt}</code><ErrorBox error={err} retry={reload}/>
    {data && <>
      <p>原题提交于 {fmt(data.submitted)}</p>
      <div className="row">
        <span className={excluded ? 'record-flag' : 'metadata'} role="status">
          {excluded ? '问题卷 · 已排除统计' : '计入统计'}
        </span>
        <button type="button" className="secondary" disabled={saving} onClick={toggleExclusion}>
          {excluded ? '取消问题卷标记' : '标记为问题卷'}
        </button>
      </div>
      <ErrorBox error={saveError}/>
      {data.aiUse === null ? <p>旧版答卷，无评分和回看记录。</p> : <>
        <p>AI 使用频率　<strong>{data.aiUse} / 10</strong></p>
        <h3>{data.reviewScope && scopeLabel[data.reviewScope]}</h3>
        <p>{data.reviewSubmitted === null ? '回看待完成' : `回看提交于 ${fmt(data.reviewSubmitted)}`}</p>
      </>}
      {data.overallAnswer && <AnswerDetail answer={data.overallAnswer}/>}
      {data.questions.map((q, index) => {
        const review = data.reviewAnswers.find(answer => answer.index === index);
        const reviewed = data.reviewIndices.includes(index);
        return <div className="panel" key={q.slot}>
          <small>第 {q.slot} 题 · {q.bank} · {q.id}{reviewed && ' · 抽中回看'}</small>
          <h3 className="question-stem">{q.stem}</h3>
          <p>原题首次选择　<OptionText question={q} index={data.answers[index]}/></p>
          <details><summary>全部选项</summary>{q.options.map((_, i) => <div key={i}><OptionText question={q} index={i}/></div>)}</details>
          {review && <AnswerDetail answer={review}/>}
        </div>;
      })}
    </>}
  </section>;
}
function AnswerDetail({answer}: {answer: OverallAnswer}) {
  return <>
    <p><strong>最看重的地方</strong>　{focusOptions[answer.focus]}</p>
    <p><strong>影响选择的原因</strong>　{reasonOptions[answer.reason]}{answer.other && `（${answer.other}）`}</p>
  </>;
}
function BankAccuracy({stats}: {stats: Stat[]}) {
  const banks = Array.from({length: originalCount}, (_, index) => ({
    slot: index + 1, name: '', correct: 0, total: 0,
  }));
  for (const {q, votes, current} of stats) {
    const bank = banks[q.slot - 1];
    if (!bank) continue;
    if (current) bank.name = q.bank;

    const marked = q.specialOptions;
    if (!marked?.length) continue;
    votes.forEach((count, index) => {
      bank.total += count;
      if (marked.includes(index)) bank.correct += count;
    });
  }

  return <section className="panel bank-accuracy" aria-labelledby="bank-accuracy-title">
    <h2 id="bank-accuracy-title">各题库总正确率</h2>
    <p>按计入统计的答卷计算，包含题库的历史版本。仅统计设有正确选项标记的题目。</p>
    <ul className="accuracy-comparison">
      {banks.map(({slot, name, total, correct}) => {
        const rate = total ? correct / total : null;
        return <li key={slot} className="accuracy-row">
          <span className="accuracy-bank">题库 {slot}{name && <small>{name}</small>}</span>
          <span className="accuracy-track" aria-hidden="true">
            {rate !== null && <span style={{width: `${rate * 100}%`}}/>}
          </span>
          {rate === null ? <small className="accuracy-value">暂无可计分作答</small>
            : <span className="accuracy-value"><strong>{accuracyPercent.format(rate)}</strong>
              <small>答对 {correct} / {total} 题次</small>
            </span>}
        </li>;
      })}
    </ul>
  </section>;
}

function AIFrequency({mode}: {mode: Mode}) {
  const {data, err, reload} = useData<{counts: number[]}>(`/api/admin?tab=ai-frequency&mode=${mode}`);
  const counts = data?.counts ?? [];
  const total = counts.reduce((sum, count) => sum + count, 0);
  const max = Math.max(...counts, 1);

  return <section className="panel" aria-labelledby="ai-frequency-title">
    <h2 id="ai-frequency-title">AI 使用频率分布</h2>
    <ErrorBox error={err} retry={reload}/>
    {data ? <>
      <p>共 {total} 份已填写频率并计入统计的答卷。</p>
      {total > 0 ? <ul className="frequency-histogram" role="list" aria-label="各分值的答卷数">
        {counts.map((count, score) => <li key={score} aria-label={`${score} 分，${count} 份`}>
          <div className="frequency-plot" aria-hidden="true">
            <div className="frequency-column" style={{height: `${count / max * 100}%`}}>
              <span>{count}</span>
            </div>
          </div>
          <span className="frequency-score" aria-hidden="true">{score}</span>
        </li>)}
      </ul> : <p>暂无可统计的频率回答。</p>}
      <p className="metadata">0 分表示几乎不用，10 分表示非常频繁。</p>
    </> : !err && <p>正在载入…</p>}
  </section>;
}

function Statistics({mode}:{mode:Mode}) {
  const {data,err,reload}=useData<Stat[]>(`/api/admin?tab=stats&mode=${mode}`);
  const [slot,setSlot]=useState(1);
  return <>
    <AIFrequency mode={mode}/>
    <ErrorBox error={err} retry={reload}/>
    {data ? <>
      <BankAccuracy stats={data}/>
      <section className="panel">
        <div className="row spread"><h2>逐题选项分布</h2>
          <select aria-label="筛选题库" value={slot} onChange={e => setSlot(+e.target.value)}>
            {Array.from({length: originalCount}, (_, i) => <option key={i} value={i + 1}>题库 {i + 1}</option>)}
          </select>
        </div>
        <p>占比按实际抽到并提交该题、且计入统计的答卷数计算。</p>
        {!data.some(s => s.q.slot === slot) && <p>这个题库暂无题目。</p>}
        {data.filter(s => s.q.slot === slot).map(({q, votes, current}, index) => {
          const total = votes.reduce((sum, count) => sum + count, 0);
          return <article className="panel" key={index}>
            <small>{q.bank} · {q.id} · {current ? '当前版本' : '历史版本'}</small>
            <h3 className="question-stem">{q.stem}</h3><small>作答 {total} 份</small>
            {votes.map((count, i) => {
              const pct = total ? Math.round(count * 1000 / total) / 10 : 0;
              return <div className="statrow" key={i}>
                <span><OptionText question={q} index={i}/></span><strong>{count} 票 · {pct}%</strong>
                <div className="bar"><i style={{width: pct + '%'}}/></div>
              </div>;
            })}
          </article>;
        })}
      </section>
    </> : !err && <p>正在载入…</p>}
  </>;
}
export default function Dashboard() {
  const banks=useData<Slot[]>('/api/admin?tab=banks');
  const [tab,setTab]=useState(0);
  const [selected,setMode]=useState<Mode|null>(null);
  const [message,setMessage]=useState('');
  const mode=selected ?? (banks.data?.length===8?'live':'demo');
  return <main className="admin"><div className="row spread"><h1>管理后台</h1><Link href="/">打开问卷首页</Link></div>
    <nav className="tabs" aria-label="管理功能">{tabs.map((name,i)=><button key={i} aria-pressed={tab===i} onClick={()=>setTab(i)}>{name}</button>)}</nav>
    <ErrorBox error={banks.err} retry={banks.reload}/>{tab===0 ? banks.data ? <><section className="panel"><h2>正式题库</h2><p>已导入 {banks.data.length} / 8 个题库 · 首页当前使用{banks.data.length===8?'正式':'示例'}问卷</p><div className="bankgrid">{Array.from({length:8},(_,i)=>{const b=banks.data?.find(b=>b.slot===i+1);return <div className="slot" key={i}><small>题库 {i+1}</small><strong>{b?.name || '待导入'}</strong><div className="row"><small>{b?.count || 0} 题</small>{!!b?.count && <a href={surveyPath(`/admin?trial=${b.slot}`)} aria-label={`试答题库 ${b.slot}`}>试答</a>}</div></div>;})}</div></section>{message && <p role="status">{message}</p>}<Importer banks={banks.data} done={()=>{setMessage('题库已成功导入。');banks.reload();}}/></> : !banks.err && '正在载入…' : <><label>数据来源 <select value={mode} onChange={e=>setMode(e.target.value as Mode)}><option value="demo">示例问卷</option><option value="live">正式问卷</option></select></label>{tab===1 ? <Records key={mode} mode={mode}/> : <Statistics key={mode} mode={mode}/>}</>}
  </main>;
}
