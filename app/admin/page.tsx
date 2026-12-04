import {surveyPath} from '../../lib/survey/paths';
import {currentBanks, isAdmin} from '../../lib/survey/server';
import {chatGPTSignInPath, getChatGPTUser} from '../chatgpt-auth';
import BankTrial from './bank-trial';
import Dashboard from './dashboard';

export const dynamic = 'force-dynamic';
export default async function Admin({searchParams}: {searchParams: Promise<{trial?: string | string[]}>}) {
  const {trial} = await searchParams;
  const slot = typeof trial === 'string' && /^[1-8]$/.test(trial) ? Number(trial) : null;
  const returnTo = slot ? `/admin?trial=${slot}` : '/admin';
  if (await isAdmin()) {
    if (!slot) return <Dashboard/>;
    const bank = (await currentBanks()).find(bank => bank.slot === slot);
    if (!bank?.questions.length) {
      return <main className="admin"><section className="question-sheet"><h1>题库 {slot} 暂无题目</h1><a href={surveyPath('/admin')}>返回题库管理</a></section></main>;
    }
    const questions = bank.questions.map(({id, stem, options}) => ({id, stem, options}));
    return <BankTrial name={bank.name} slot={slot} questions={questions}/>;
  }
  const signedIn=!!await getChatGPTUser();
  return <main className="admin"><section className="question-sheet"><h1>管理后台</h1><p>{signedIn?'当前账号没有管理权限。':'请使用网站所有者的账号登录。'}</p>{!signedIn && <a className="primary" target="_top" href={chatGPTSignInPath(returnTo)}>管理员登录</a>} <a className="secondary" href={surveyPath('/')}>返回问卷</a></section></main>;
}
