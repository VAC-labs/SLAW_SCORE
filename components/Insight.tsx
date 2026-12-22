'use client';
import { useEffect, useRef, useState } from 'react';
import { PASS, type Point } from '../lib/core';
import type { Trend } from '../lib/data';

const f1 = (n: number) => n.toFixed(1);
const sign = (n: number) => { const t = f1(Math.abs(n)); return t === '0.0' ? t : `${n > 0 ? '+' : '-'}${t}`; };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
type Got = { id: string; list: Trend[] } | null;

export default function Insight({ get, found, setFound }: { get: <T>(url: string) => Promise<T>; found: Got; setFound: (v: Got) => void }) {
  const [id, setId] = useState(found?.id ?? ''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  async function find(e: React.FormEvent) {
    e.preventDefault();
    const q = id.trim();
    if (!q || busy) return;
    setBusy(true); setErr('');
    try { setFound({ id: q, list: await get<Trend[]>(`/api/insight?id=${encodeURIComponent(q)}`) }); } catch (x) { setErr((x as Error).message); setFound(null); }
    setBusy(false);
  }
  return (
    <>
      <div className="head"><div><h1>인사이트</h1><p className="note">아이디를 입력하면 강의별 성적 추이를 볼 수 있습니다.</p></div></div>
      <form className="find" onSubmit={find}><input id="who" aria-label="아이디 또는 고유번호" placeholder="아이디 또는 고유번호" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" value={id} onChange={(e) => setId(e.target.value)} /><button disabled={busy}>{busy ? '찾는 중' : '조회'}</button></form>
      <div role="status">
        {err && <p className="err left">{err}</p>}
        {found && !found.list.length && <section className="card"><p className="big">‘{found.id}’의 성적이 없습니다</p><p className="note">성적표에 적힌 아이디와 같은지 확인하세요. ‘이메일’로 표시된 답안은 찾을 수 없습니다.</p></section>}
      </div>
      {found?.list.map((t) => <Course key={t.key} t={t} />)}
    </>
  );
}

function Course({ t }: { t: Trend }) {
  const hit = t.points.filter((p): p is Point & { me: number; rank: number } => p.me != null);
  if (!hit.length) return null;
  const gap = (p: { me: number; avg: number }) => p.me - p.avg;
  const best = hit.reduce((a, b) => (b.me > a.me ? b : a)), last = hit.at(-1)!, g = mean(hit.slice(-3).map(gap)), rounded = Math.round(Math.abs(g) * 10) / 10;
  const many = Math.min(3, hit.length), fails = hit.filter((p) => p.full && p.me < p.full * PASS).length, wide = Math.max(1, ...hit.map((p) => Math.abs(gap(p))));
  return (
    <section className="course" aria-label={t.name}>
      <h2 className="ct">{t.name}</h2>
      <div className="grid num">
        <div className="card full lead"><p className="big">{many > 1 ? `최근 ${many}회 점수는` : '이번 점수는'} 평균{rounded ? `보다 ${f1(rounded)}점 ${g < 0 ? '낮습니다' : '높습니다'}` : '과 같습니다'}</p></div>
        <div className="card stat"><p>최고 점수</p><b>{f1(best.me)}</b><span className="note">{best.week}주차</span></div>
        <div className="card stat"><p>최근 석차</p><b>{last.rank}<small> / {last.n}</small></b><span className="note">{last.week}주차, 상위 {Math.ceil((last.rank / last.n) * 100)}%</span></div>
        <div className="card stat"><p>답안 제출</p><b>{hit.length}<small> / {t.points.length}회</small></b><span className="note">채점 완료 주차</span></div>
        <div className="card stat"><p>과락</p><b>{fails}<small>회</small></b><span className="note">배점의 40% 미만</span></div>
        <div className="card wide"><h3>점수 추이</h3><p className="note">파란 선은 조회한 아이디의 점수, 점선은 평균입니다.</p><Line d={t.points} /></div>
        <div className="card gap"><h3>평균과의 차이</h3><p className="note">가운데 선이 평균입니다.</p>{t.points.map((p) => (
          <div className="diff" key={p.week}><span>{p.week}주차</span><div>{p.me != null && <i style={{ width: `${(Math.abs(p.me - p.avg) / wide) * 48}%`, [p.me < p.avg ? 'right' : 'left']: '50%', background: `var(--${p.me < p.avg ? 'orange' : 'green'})` }} />}</div><span>{p.me == null ? <span className="note">없음</span> : sign(p.me - p.avg)}</span></div>))}</div>
      </div>
    </section>
  );
}

function Line({ d }: { d: Point[] }) {
  const ref = useRef<SVGSVGElement>(null), [W, setW] = useState(0), H = 300;
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(e.contentRect.width)); ro.observe(ref.current!); return () => ro.disconnect(); }, []);
  const full = Math.max(...d.map((p) => p.full)), F = full || Math.ceil(Math.max(...d.map((p) => Math.max(p.me ?? 0, p.avg))) / 10) * 10 + 10;
  const x = (i: number) => (d.length > 1 ? 38 + (i * (W - 66)) / (d.length - 1) : W / 2), y = (n: number) => H - 28 - (n / F) * (H - 46);
  const path = (v: (p: Point) => number | null) => { let up = true; return d.map((p, i) => { const n = v(p); if (n == null) { up = true; return ''; } const o = `${up ? 'M' : 'L'}${x(i)} ${y(n)}`; up = false; return o; }).join(''); };
  const lines = full ? [0, full * PASS, full] : [0, F];
  return (
    <svg ref={ref} className="trend" height={H} role="img" aria-label={d.map((p) => `${p.week}주차 ${p.me == null ? '없음' : f1(p.me)}`).join(', ')}>
      {W > 0 && <>
        {lines.map((g) => <g key={g}><path d={`M36 ${y(g)}H${W - 8}`} stroke="var(--line)" /><text x="28" y={y(g) + 4} textAnchor="end">{g}</text></g>)}
        {full > 0 && <text x={W - 8} y={y(full * PASS) + 18} textAnchor="end">과락 기준</text>}
        <path d={path((p) => p.avg)} fill="none" stroke="var(--text)" strokeWidth="2" strokeDasharray="3 6" strokeLinecap="round" />
        <path d={path((p) => p.me)} fill="none" stroke="var(--blue)" strokeWidth="3.500" strokeLinejoin="round" strokeLinecap="round" />
        {d.map((p, i) => <g key={p.week}><text x={x(i)} y={H - 6} textAnchor="middle">{p.week}주</text>{p.me != null && <><circle cx={x(i)} cy={y(p.me)} r="5" fill="var(--blue)" stroke="var(--card)" strokeWidth="2" /><text className="v" x={x(i)} y={Math.min(y(p.me), y(p.avg)) - 12} textAnchor="middle">{f1(p.me)}</text></>}</g>)}
      </>}
    </svg>
  );
}
