import { createSign } from 'node:crypto';
import { COURSES, parseScores, parseSettings, type Grid, type Row } from './core.ts';
import { cached, env, ext } from './http.ts';

const token = cached(50 * 60_000, async () => {
  const acc = JSON.parse(env('GOOGLE_SERVICE_ACCOUNT_JSON')) as { client_email: string; private_key: string };
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000), aud = 'https://oauth2.googleapis.com/token';
  const head = `${b({ alg: 'RS256', typ: 'JWT' })}.${b({ iss: acc.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', aud, iat: now, exp: now + 3600 })}`;
  const sig = createSign('RSA-SHA256').update(head).sign(acc.private_key.replace(/\\n/g, '\n'), 'base64url');
  const r = await fetch(ext(aud), { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${sig}` }), cache: 'no-store' });
  if (!r.ok) throw new Error(`구글 인증 오류 ${r.status}`);
  return ((await r.json()) as { access_token: string }).access_token;
});

async function get<T>(id: string, path: string): Promise<T> {
  const r = await fetch(ext(`https://sheets.googleapis.com/v4/spreadsheets/${id}${path}`), { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' });
  if (!r.ok) throw new Error(`구글시트 오류 ${r.status}`);
  return r.json() as Promise<T>;
}
async function tabs(id: string, names: string[]): Promise<Grid[]> {
  if (!names.length) return [];
  const q = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE' });
  names.forEach((n) => q.append('ranges', `'${n}'`));
  const j = await get<{ valueRanges: { values?: Grid }[] }>(id, `/values:batchGet?${q}`);
  return j.valueRanges.map((v) => v.values ?? []);
}

/** 공개설정 탭은 첨삭현황 시트에 둔다. 따로 두려면 SETTINGS_SHEET_ID 를 넣는다. */
export const loadSettings = cached(60_000, async () => {
  const [set] = await tabs(process.env.SETTINGS_SHEET_ID || env('SCORE_SHEET_ID'), ['공개설정']);
  return parseSettings(set);
});

/** 공개된 주차 시트만 읽는다. 강사료가 있는 '집계' 등 다른 시트는 요청하지 않는다. */
export const loadScores = cached(60_000, async () => {
  const id = env('SCORE_SHEET_ID');
  const [settings, meta] = await Promise.all([loadSettings(), get<{ sheets: { properties: { title: string } }[] }>(id, '?fields=sheets.properties.title')]);
  const exist = new Set(meta.sheets.map((s) => s.properties.title));
  const want = settings.filter((s) => s.score).map((s) => ({ k: `${s.course}-${s.week}`, tab: COURSES.find((c) => c.key === s.course)!.tab(s.week) })).filter((w) => exist.has(w.tab));
  const grids = await tabs(id, want.map((w) => w.tab));
  const out = new Map<string, Row[]>();
  grids.forEach((g, i) => { try { out.set(want[i].k, parseScores(g)); } catch (e) { console.error(want[i].tab, e); } });
  return out;
});
