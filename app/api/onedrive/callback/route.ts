import { cookies } from 'next/headers';
import { same } from '../../../../lib/crypto.ts';
import { connect } from '../../../../lib/onedrive.ts';

const page = (t: string, status = 200) => new Response(t, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
export async function GET(req: Request) {
  const u = new URL(req.url), jar = await cookies(), state = jar.get('od_state')?.value;
  const code = u.searchParams.get('code');
  if (!code || !state || !same(state, u.searchParams.get('state') ?? '')) return page('연결을 다시 시작하세요: /api/onedrive/connect', 400);
  jar.delete({ name: 'od_state', path: '/api/onedrive' });
  try {
    return (await connect(code, `${u.origin}/api/onedrive/callback`)) ? page('OneDrive 연결을 마쳤습니다. 이 창을 닫으셔도 됩니다.') : page('지정된 OneDrive 계정이 아닙니다.', 403);
  } catch (e) {
    console.error(e);
    return page('OneDrive 연결에 실패했습니다. 환경변수를 확인하세요.', 502);
  }
}
