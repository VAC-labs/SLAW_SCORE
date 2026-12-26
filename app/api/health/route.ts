import { countAnswers } from '../../../lib/data.ts';
import { listBest, loadQuestions, loadScores } from '../../../lib/google.ts';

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
    const why = (x: unknown) => { console.error(x); const m = (x as Error).message; return /^(?:구글[가-힣]+|문제DB) 오류 \d+( [A-Z_]+)?$/.test(m) ? m : '실패'; };
    try { out['구글시트 연결'] = `정상, 성적 ${(await loadScores()).weeks.size}개 주차, 실강생 명단 ${(await loadScores()).roster.length}명`; } catch (x) { out['구글시트 연결'] = why(x); }
    try { out['구글드라이브 연결'] = `정상, 최고답안 ${(await listBest()).length}개`; } catch (x) { out['구글드라이브 연결'] = why(x); }
    try { out['첨삭답안 연결'] = await countAnswers(); } catch (x) { out['첨삭답안 연결'] = why(x); }
    try { out['문제DB 연결'] = `정상, 출제 문항 ${(await loadQuestions()).length}개`; } catch (x) { out['문제DB 연결'] = why(x); }
  }
  return Response.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
