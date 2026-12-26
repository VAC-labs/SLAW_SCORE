import { createSign } from 'node:crypto';
import { COURSES, parseBestAnswer, parseQuestions, parseRoster, parseScores, type AnswerFile, type Grid, type Pair, type Row } from './core.ts';
import { mac } from './crypto.ts';
import { SCHEDULE } from './schedule.ts';
import { cached, env, ext } from './http.ts';

const token = cached(50 * 60_000, async () => {
  const acc = JSON.parse(env('GOOGLE_SERVICE_ACCOUNT_JSON')) as { client_email: string; private_key: string };
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000), aud = 'https://oauth2.googleapis.com/token';
  const head = `${b({ alg: 'RS256', typ: 'JWT' })}.${b({ iss: acc.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.readonly', aud, iat: now, exp: now + 3600 })}`;
  const sig = createSign('RSA-SHA256').update(head).sign(acc.private_key.replace(/\\n/g, '\n'), 'base64url');
  const r = await fetch(ext(aud), { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${sig}` }), cache: 'no-store' });
  if (!r.ok) throw new Error(`구글 인증 오류 ${r.status}`);
  return ((await r.json()) as { access_token: string }).access_token;
});

const call = async (url: string) => fetch(ext(url), { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' });
async function json<T>(what: string, url: string): Promise<T> {
  const r = await call(url);
  if (!r.ok) {
    const e = ((await r.json().catch(() => null)) as { error?: { status?: string; details?: { reason?: string }[] } } | null)?.error;
    throw new Error(`${what} 오류 ${r.status} ${e?.details?.find((d) => d.reason)?.reason ?? e?.status ?? ''}`.trim());
  }
  return r.json() as Promise<T>;
}
const get = <T,>(id: string, path: string) => json<T>('구글시트', `https://sheets.googleapis.com/v4/spreadsheets/${id}${path}`);
async function tabs(id: string, names: string[]): Promise<Grid[]> {
  if (!names.length) return [];
  const q = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE' });
  names.forEach((n) => q.append('ranges', `'${n}'`));
  const j = await get<{ valueRanges: { values?: Grid }[] }>(id, `/values:batchGet?${q}`);
  return j.valueRanges.map((v) => v.values ?? []);
}

/** 공개된 주차 시트와 "GS n기 실강생" 명단(아이디·고유번호 짝)만 읽는다. 강사료가 있는 '집계' 등 다른 시트는 요청하지 않는다. */
export const loadScores = cached(60_000, async () => {
  const id = env('SCORE_SHEET_ID');
  const meta = await get<{ sheets: { properties: { title: string } }[] }>(id, '?fields=sheets.properties.title');
  const exist = new Set(meta.sheets.map((s) => s.properties.title));
  const want = SCHEDULE.filter((s) => s.score).map((s) => ({ k: `${s.course}-${s.week}`, tab: COURSES.find((c) => c.key === s.course)!.tab(s.week) })).filter((w) => exist.has(w.tab));
  const lists = [...exist].filter((t) => /^GS \d+기 실강생$/.test(t));
  const grids = await tabs(id, [...want.map((w) => w.tab), ...lists]);
  const out = new Map<string, Row[]>();
  want.forEach((_, i) => { const g = grids[i]; try { out.set(want[i].k, parseScores(g)); } catch (e) { console.error(want[i].tab, e); } });
  const roster: Pair[] = grids.slice(want.length).flatMap(parseRoster);
  return { weeks: out, roster };
});

export type DriveFile = { id: string; item: string; course: string; week: number; label: string; code: string; saveAs: string; time: string };
const DRIVE = 'https://www.googleapis.com/drive/v3/files';

const scoreFile = cached(60 * 60_000, async () => {
  const f = await json<{ name: string; owners?: { emailAddress: string }[] }>('구글드라이브', `${DRIVE}/${env('SCORE_SHEET_ID')}?fields=name,owners(emailAddress)`);
  const owner = f.owners?.[0]?.emailAddress;
  if (!owner) throw new Error('구글드라이브 오류 NO_OWNER');
  return { name: f.name, mine: `'${owner.replace(/'/g, "\\'")}' in owners and trashed = false` };
});

/** 첨삭현황과 같은 회차("38회")의 문제DB 시트를 이름으로 찾는다. 서비스 계정에 공유돼 있어야 한다. */
export const loadQuestions = cached(10 * 60_000, async () => {
  const { name, mine } = await scoreFile(), round = /\d+회/.exec(name)?.[0] ?? '';
  const q = new URLSearchParams({ q: `name contains '문제DB' and mimeType = 'application/vnd.google-apps.spreadsheet' and ${mine}`, fields: 'files(id,name)' });
  const { files } = await json<{ files: { id: string; name: string }[] }>('구글드라이브', `${DRIVE}?${q}`);
  const db = files.find((f) => f.name.includes(round) && f.name.includes('문제DB'));
  if (!db) throw new Error('문제DB 오류 404 NOT_SHARED');
  const meta = await get<{ sheets: { properties: { title: string } }[] }>(db.id, '?fields=sheets.properties.title');
  return parseQuestions((await tabs(db.id, [meta.sheets[0].properties.title]))[0]);
});

/** 서비스 계정에 공유된 폴더에서 최고답안을 찾는다. 첨삭현황 시트와 소유자가 같은 파일만 쓴다. */
export const listBest = cached(5 * 60_000, async (): Promise<DriveFile[]> => {
  const { mine } = await scoreFile();
  const out: DriveFile[] = [];
  let page = '';
  do {
    const q = new URLSearchParams({ q: `name contains '최고답안' and mimeType = 'application/pdf' and ${mine}`, fields: 'nextPageToken,files(id,name,createdTime)', pageSize: '200' });
    if (page) q.set('pageToken', page);
    const j = await json<{ files: { id: string; name: string; createdTime: string }[]; nextPageToken?: string }>('구글드라이브', `${DRIVE}?${q}`);
    for (const f of j.files) {
      const p = parseBestAnswer(f.name);
      if (p) out.push({ ...p, time: f.createdTime, item: f.id, id: mac('file', f.id).slice(0, 16) });
    }
    page = j.nextPageToken ?? '';
  } while (page);
  return out;
});
/** "[과정] 첨삭답안" 폴더 아래 "N주차" 폴더에 바로 들어 있는 PDF. 그 안의 하위 폴더(첨삭 전 원본)는 읽지 않는다. */
export const listAnswers = cached(5 * 60_000, async () => {
  const { mine } = await scoreFile(), FOLDER = "mimeType = 'application/vnd.google-apps.folder'";
  type F = { id: string; name: string; modifiedTime: string; parents?: string[] };
  const list = async (query: string) => {
    const out: F[] = [];
    let page = '';
    do {
      const q = new URLSearchParams({ q: query, fields: 'nextPageToken,files(id,name,modifiedTime,parents)', pageSize: '1000' });
      if (page) q.set('pageToken', page);
      const j = await json<{ files: F[]; nextPageToken?: string }>('구글드라이브', `${DRIVE}?${q}`);
      out.push(...j.files);
      page = j.nextPageToken ?? '';
    } while (page);
    return out;
  };
  const inside = (ids: string[]) => `(${ids.map((i) => `'${i}' in parents`).join(' or ')}) and trashed = false`;
  const roots = new Map<string, string>(), weeks = new Map<string, string>(), out = new Map<string, (AnswerFile & { item: string })[]>();
  for (const f of await list(`name contains '첨삭답안' and ${FOLDER} and ${mine}`)) {
    const c = COURSES.find((x) => f.name.normalize('NFC').trim().startsWith(`[${x.name}]`));
    if (c) roots.set(f.id, c.key);
  }
  if (!roots.size) return out;
  for (const f of await list(`${inside([...roots.keys()])} and ${FOLDER}`)) {
    const w = /^(\d+)주차$/.exec(f.name.normalize('NFC').trim()), c = roots.get(f.parents?.[0] ?? '');
    if (w && c) weeks.set(f.id, `${c}-${+w[1]}`);
  }
  if (!weeks.size) return out;
  for (const f of await list(`${inside([...weeks.keys()])} and mimeType = 'application/pdf'`)) {
    const k = weeks.get(f.parents?.[0] ?? '');
    if (k) out.set(k, [...(out.get(k) ?? []), { id: mac('answer', f.id).slice(0, 16), item: f.id, name: f.name, time: f.modifiedTime }]);
  }
  return out;
});
export const download = (item: string) => call(`${DRIVE}/${encodeURIComponent(item)}?alt=media`);
