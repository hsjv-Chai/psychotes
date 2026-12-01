import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {title:'心行问卷', description:'八道单选题，匿名填写心行问卷。'};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="zh-CN"><body><header><a className="brand" href="/"><i className="mark" aria-hidden="true"><b/><b/><b/><b/></i>心行问卷</a></header>{children}</body></html>;
}
