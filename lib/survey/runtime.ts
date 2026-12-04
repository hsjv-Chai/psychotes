import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../app/chatgpt-auth';

export function database() {
  if (!env.DB) throw Error('数据库未连接');
  return env.DB;
}

export async function isAdmin() {
  const user = await getChatGPTUser();
  const expected = env.ADMIN_EMAIL || process.env.ADMIN_EMAIL;
  return !!expected && !!user && user.email.toLowerCase() === expected.trim().toLowerCase();
}

export function requestOrigin(req: Request) {
  return new URL(req.url).origin;
}
