import {surveyPath} from './paths';

export async function request<T>(url:string, body?:unknown): Promise<T> {
  const res = await fetch(surveyPath(url), body === undefined ? {cache:'no-store'} : {method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw Error((data as {error?:string})?.error || '暂时无法连接，请稍后重试。');
  return data as T;
}
