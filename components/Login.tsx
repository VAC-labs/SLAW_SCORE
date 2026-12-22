'use client';
import { useRef, useState } from 'react';

export const Kakao = () => (
  <a className="kakao" href="https://open.kakao.com/me/appraisaltheory" target="_blank" rel="noopener">
    <svg width="22" height="21" viewBox="0 0 22 21" aria-hidden="true"><path fill="#191919" d="M11 1C5.200 1 .8 4.600.8 9c0 2.900 1.900 5.400 4.700 6.800l-1 3.600c-.1.400.3.700.7.500l4.300-2.900 1.500.1c5.800 0 10.200-3.600 10.200-8.100S16.800 1 11 1z" /></svg>
    카카오톡 문의
  </a>
);

export default function Login({ done = () => location.reload(), hint, face = '/profile.png' }: { done?: () => void; hint?: string; face?: string }) {
  const [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [ok, setOk] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function send(v: string) {
    if (busy) return;
    if (v.length < 6) return setErr('6자리를 모두 입력하세요.');
    setBusy(true);
    try {
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: v }) });
      if (r.ok) { setOk(true); setTimeout(done, 1000); return; }
      setErr(((await r.json()) as { error: string }).error);
    } catch { setErr('연결이 끊겼습니다. 다시 입력하세요.'); }
    setPw(''); setBusy(false);
    requestAnimationFrame(() => input.current?.focus());
  }
  return (
    <main className="login">
      <form className="lock" autoComplete="off" onSubmit={(e) => { e.preventDefault(); send(pw); }}>
        <img className="face" src={face} width={112} height={112} alt="오성범 평가사" />
        <h1>감정평가이론 | 오성범 평가사</h1>
        <label htmlFor="pw">비밀번호 6자리를 입력하세요</label>
        <div className="pin">
          {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={`${i < pw.length ? 'on' : ''} ${i === Math.min(pw.length, 5) ? 'cur' : ''}`} />)}
          <input ref={input} id="pw" type="password" inputMode="numeric" maxLength={6} autoComplete="off" autoFocus value={pw} disabled={busy} aria-describedby="err"
            onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setPw(v); if (v) setErr(''); if (v.length === 6) send(v); }} />
        </div>
        <p id="err" className="err" role="alert">{busy ? '' : err}</p>
        <Kakao />
        {hint && <p className="note hint">{hint}</p>}
      </form>
      <div className="toast" role="status">{ok && <p><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="11" fill="#34c759" /><path d="M6 11.500l3.500 3.500L16 8" fill="none" stroke="#fff" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round" /></svg>승인되었습니다</p>}</div>
    </main>
  );
}
