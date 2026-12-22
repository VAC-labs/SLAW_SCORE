// Upstash Redis(REST). OneDrive 연결 정보를 보관한다.
import { ext } from './http.ts';

async function run(cmds: (string | number)[][]): Promise<unknown[]> {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Redis 환경변수가 없습니다.');
  const r = await fetch(ext(`${url}/pipeline`), { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmds), cache: 'no-store' });
  if (!r.ok) throw new Error(`Redis 오류 ${r.status}`);
  const out = (await r.json()) as { result?: unknown; error?: string }[];
  const bad = out.find((x) => x.error);
  if (bad) throw new Error(`Redis 오류 ${bad.error}`);
  return out.map((x) => x.result);
}
export const getKey = async (k: string) => ((await run([['GET', k]]))[0] as string | null) ?? null;
export const setKey = async (k: string, v: string) => { await run([['SET', k, v]]); };
