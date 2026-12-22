import { loadScores } from '../../../lib/google.ts';

export const dynamic = 'force-dynamic';

/** 설정 점검. 값은 절대 내보내지 않고 상태만 알려준다. */
export async function GET() {
  const e = process.env;
  const check = (name: string, ok: (v: string) => boolean, bad: string) => (!e[name] ? '없음' : ok(e[name]!) ? '정상' : bad);
  const key = (v: string) => { try { const j = JSON.parse(v); return !!j.client_email && !!j.private_key; } catch { return false; } };
  const out: Record<string, string> = {
    SITE_PASSWORD: check('SITE_PASSWORD', (v) => /^\d{6}$/.test(v.trim()), '숫자 6자리가 아님'),
    SESSION_SECRET: check('SESSION_SECRET', (v) => v.length >= 32, '32자보다 짧음'),
    SCORE_SHEET_ID: check('SCORE_SHEET_ID', (v) => /^[\w-]{30,}$/.test(v), '형식이 다름'),
    GOOGLE_SERVICE_ACCOUNT_JSON: check('GOOGLE_SERVICE_ACCOUNT_JSON', key, 'JSON 전체가 아님'),
  };
  if (out.SCORE_SHEET_ID === '정상' && out.GOOGLE_SERVICE_ACCOUNT_JSON === '정상') {
    try { out['구글시트 연결'] = `정상, 성적 ${(await loadScores()).size}개 주차`; } catch (x) { console.error(x); out['구글시트 연결'] = /^구글[가-힣 ]+오류 \d+( [A-Z_]+)?$/.test((x as Error).message) ? (x as Error).message : '실패'; }
  }
  return Response.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
