import {surveyPath} from '../lib/survey/paths';
import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: '问卷',
  description: '八道单选题，匿名填写问卷。',
  icons: {icon: {url: surveyPath('/favicon.svg'), type: 'image/svg+xml', sizes: 'any'}},
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="zh-CN"><body><header><a className="brand" href={surveyPath('/')}><i className="mark" aria-hidden="true"><b/><b/><b/><b/></i>问卷</a></header>{children}</body></html>;
}
