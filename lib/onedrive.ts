import { COURSES, parseFileName, type Kind } from './core.ts';
import { mac, open, seal } from './crypto.ts';
import { cached, env, ext } from './http.ts';
import { getKey, setKey } from './store.ts';

const AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0';
const SCOPE = 'offline_access Files.Read';
const KEY = 'onedrive:refresh';
const GRAPH = 'https://graph.microsoft.com/v1.0';

async function exchange(body: Record<string, string>) {
  const r = await fetch(ext(`${AUTH}/token`), { method: 'POST', cache: 'no-store', body: new URLSearchParams({ client_id: env('MS_CLIENT_ID'), client_secret: env('MS_CLIENT_SECRET'), scope: SCOPE, ...body }) });
  if (!r.ok) throw new Error(`OneDrive 인증 오류 ${r.status}`);
  return r.json() as Promise<{ access_token: string; refresh_token?: string }>;
}
export const authorizeUrl = (redirect: string, state: string) =>
  `${AUTH}/authorize?${new URLSearchParams({ client_id: env('MS_CLIENT_ID'), response_type: 'code', redirect_uri: redirect, scope: SCOPE, state, prompt: 'select_account' })}`;

/** 정해 둔 OneDrive 의 주인이 로그인했을 때만 연결을 저장한다. */
export async function connect(code: string, redirect: string) {
  const t = await exchange({ grant_type: 'authorization_code', code, redirect_uri: redirect });
  const r = await fetch(ext(`${GRAPH}/me/drive?$select=id`), { headers: { Authorization: `Bearer ${t.access_token}` }, cache: 'no-store' });
  const id = r.ok ? ((await r.json()) as { id: string }).id : '';
  if (!t.refresh_token || id.toLowerCase() !== env('ONEDRIVE_DRIVE_ID').toLowerCase()) return false;
  await setKey(KEY, seal(t.refresh_token));
  return true;
}

const token = cached(45 * 60_000, async () => {
  const saved = await getKey(KEY);
  if (!saved) throw new Error('OneDrive 가 아직 연결되지 않았습니다.');
  const t = await exchange({ grant_type: 'refresh_token', refresh_token: open(saved) });
  if (t.refresh_token) await setKey(KEY, seal(t.refresh_token)); // 쓸 때마다 갱신해 90일 만료를 미룬다.
  return t.access_token;
});

export type DriveFile = { id: string; item: string; course: string; week: number; kind: Kind; label: string; saveAs: string };

export const listFiles = cached(5 * 60_000, async (): Promise<DriveFile[]> => {
  const auth = { Authorization: `Bearer ${await token()}` };
  const lists = await Promise.all(COURSES.map(async (c) => {
    const path = `${env('ONEDRIVE_ROOT')}/${c.folder}`.split('/').map(encodeURIComponent).join('/');
    let url: string | undefined = `${GRAPH}/me/drive/root:/${path}:/children?$select=id,name,file&$top=200`;
    const out: DriveFile[] = [];
    while (url) {
      const r: Response = await fetch(ext(url), { headers: auth, cache: 'no-store' });
      if (r.status === 404) break; // 아직 만들지 않은 기수 폴더
      if (!r.ok) throw new Error(`OneDrive 목록 오류 ${r.status}`);
      const j = (await r.json()) as { value: { id: string; name: string; file?: object }[]; '@odata.nextLink'?: string };
      for (const f of j.value) {
        const p = f.file && parseFileName(f.name);
        if (p && p.course === c.key) out.push({ ...p, item: f.id, id: mac('file', f.id).slice(0, 16) });
      }
      url = j['@odata.nextLink'];
    }
    return out;
  }));
  return lists.flat().sort((a, b) => a.label.localeCompare(b.label, 'ko'));
});

export async function download(item: string) {
  return fetch(ext(`${GRAPH}/me/drive/items/${encodeURIComponent(item)}/content`), { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' });
}
