import {isAdmin} from '../../lib/survey/server';
import {chatGPTSignInPath, getChatGPTUser} from '../chatgpt-auth';
import Dashboard from './dashboard';
export const dynamic = 'force-dynamic';
export default async function Admin() {
  if (await isAdmin()) return <Dashboard/>;
  const signedIn=!!await getChatGPTUser();
  return <main className="admin"><section className="question-sheet"><h1>管理后台</h1><p>{signedIn?'当前账号没有管理权限。':'请使用网站所有者的账号登录。'}</p>{!signedIn && <a className="primary" target="_top" href={chatGPTSignInPath('/admin')}>管理员登录</a>} <a className="secondary" href="/">返回问卷</a></section></main>;
}
