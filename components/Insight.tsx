'use client';
import { useEffect, useRef, useState } from 'react';
import { PASS, type Point } from '../lib/core';
import type { Trend } from '../lib/data';

const f1 = (n: number) => n.toFixed(1);
const sign = (n: number) => { const t = f1(Math.abs(n)); return t === '0.0' ? t : `${n > 0 ? '+' : '-'}${t}`; };
type Got = { id: string; list: Trend[] } | null;
type Hit = Point & { me: number; rank: number };
const range = (a: number[], f: (n: number) => string) => { const [lo, hi] = [f(Math.min(...a)), f(Math.max(...a))]; return lo === hi ? lo : `${lo}~${hi}`; };

export default function Insight({ courses, get, found, setFound }: { courses: { key: string; name: string }[]; get: <T>(url: string) => Promise<T>; found: Got; setFound: (v: Got) => void }) {
  const [id, setId] = useState(found?.id ?? ''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [c, setC] = useState(found?.list[0]?.key ?? courses[0].key);
  async function find(e: React.FormEvent) {
    e.preventDefault();
    const q = id.trim();
    if (!q || busy) return;
    setBusy(true); setErr('');
    try {
      const list = await get<Trend[]>(`/api/insight?id=${encodeURIComponent(q)}`);
      setFound({ id: q, list });
      if (list.length && !list.some((t) => t.key === c)) setC(list[0].key);
    } catch (x) { setErr((x as Error).message); setFound(null); }
    setBusy(false);
  }
  const t = found?.list.find((x) => x.key === c), name = courses.find((x) => x.key === c)!.name;
  return (
    <>
      <div className="head ins"><h1>인사이트</h1>
        <form className="find" onSubmit={find}><input id="who" type="search" aria-label="아이디 또는 고유번호" placeholder="아이디 또는 고유번호" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" value={id} onChange={(e) => setId(e.target.value)} /><button disabled={busy}>{busy ? '찾는 중' : '조회'}</button></form></div>
      <div className="seg" role="group" aria-label="강의 선택">{courses.map((x) => <button key={x.key} aria-pressed={x.key === c} onClick={() => setC(x.key)}>{x.name}</button>)}</div>
      <Bubble>{err ? `${err}` : !found ? '아이디를 알려주시면 그동안의 성적을 정리해 드릴게요!' : t ? talk(t.points)
        : found.list.length ? `${name}에는 제출한 답안이 없어요. 위에서 다른 강의를 골라 보세요.` : `‘${found.id}’로 찾은 성적이 없어요. 성적표에 적힌 아이디와 같은지 확인해 주세요. ‘이메일’로 표시된 답안은 찾을 수 없어요.`}</Bubble>
      {t && <Course key={t.key} t={t} />}
    </>
  );
}

const Bubble = ({ children }: { children: React.ReactNode }) => <div className="talk"><img src="/profile.png" width={52} height={52} alt="" /><p role="status">{children}</p></div>;

/** 성적 흐름을 두세 문장으로 풀어 준다. */
function talk(points: Point[]): string {
  const hit = points.filter((p): p is Hit => p.me != null);
  if (!hit.length) return '확인할 수 있는 답안이 없어요.';
  const mean = (a: Hit[]) => a.reduce((x, p) => x + p.me - p.avg, 0) / a.length;
  const n = Math.min(3, hit.length), now = mean(hit.slice(-n)), size = f1(Math.abs(now)), when = n > 1 ? `최근 ${n}회는` : '이번 답안은';
  const out = [now >= 1 ? `${when} 평균보다 ${size}점 높아요. 잘하고 있어요!` : now <= -1 ? `${when} 평균보다 ${size}점 낮아요. 조금만 더 힘내 봐요!` : `${when} 평균과 비슷해요.`];
  if (hit.length >= 6) {
    const move = now - mean(hit.slice(0, 3));
    if (move >= 1) out.push(`처음 3회 때보다 평균 대비 ${f1(move)}점 올랐어요.`);
    else if (move <= -1) out.push(`${now >= 1 ? '다만 ' : ''}처음 3회 때보다 평균 대비 ${f1(-move)}점 내려갔으니 요즘 답안을 다시 살펴보세요.`);
    else out.push('처음부터 지금까지 꾸준하네요.');
  }
  const asked = hit.reduce((a, p) => a + p.asked, 0), fails = hit.reduce((a, p) => a + p.fails, 0), miss = points.length - hit.length;
  if (asked) out.push(fails ? `과락이 나온 문제가 ${fails}개 있으니 한 번 더 풀어 보면 좋겠어요.` : '과락 문제는 하나도 없어요!');
  if (miss) out.push(`답안을 내지 않은 ${miss}회분도 꼭 풀어 보세요.`);
  return out.join(' ');
}

const Strip = ({ at }: { at: number[] }) => <span className="strip" aria-hidden="true">{at.map((x, i) => <i key={i} style={{ left: `${x * 100}%` }} />)}</span>;

function Course({ t }: { t: Trend }) {
  const hit = t.points.filter((p): p is Hit => p.me != null);
  if (!hit.length) return null;
  const add = (f: (p: Hit) => number) => hit.reduce((a, p) => a + f(p), 0);
  const low = hit.reduce((a, b) => (b.me < a.me ? b : a)), worst = hit.reduce((a, b) => (b.rank > a.rank ? b : a));
  const gap = (p: Hit) => p.me - p.avg, wide = Math.max(1, ...hit.map((p) => Math.abs(gap(p))));
  const top = Math.max(...hit.map((p) => p.full || p.me)), asked = add((p) => p.asked);
  return (
    <div className="grid num">
      <div className="card stat"><p>답안 제출</p><b>{hit.length}<small> / {t.points.length}회</small></b></div>
      <div className="card stat"><p>과락 문제</p><b>{asked ? add((p) => p.fails) : '–'}{asked > 0 && <small> / {asked}문제</small>}</b></div>
      <div className="card stat"><p>점수 분포</p><b>{range(hit.map((p) => p.me), f1)}<small>점</small></b><Strip at={hit.map((p) => p.me / top)} /><span className="ends"><span>0점</span><span>{top}점</span></span></div>
      <div className="card stat"><p>석차 분포</p><b>{range(hit.map((p) => p.rank), String)}<small>등</small></b><Strip at={hit.map((p) => (p.n > 1 ? (p.rank - 1) / (p.n - 1) : 0))} /><span className="ends"><span>1등</span><span>마지막</span></span></div>
      <div className="card stat"><p>최저 점수</p><b>{f1(low.me)}<small>점</small></b><span className="note">{low.week}주차</span></div>
      <div className="card stat"><p>최저 석차</p><b>{worst.rank}<small>등 / {worst.n}명</small></b><span className="note">{worst.week}주차</span></div>
      <div className="card wide"><h3>점수 추이</h3><p className="legend"><span className="me">점수</span><span className="av">평균</span><span className="ps">과락 기준</span></p><Line d={t.points} /></div>
      <div className="card gap"><h3>평균과의 차이</h3><p className="note">가운데 선이 평균입니다.</p>{t.points.map((p) => (
        <div className="diff" key={p.week}><span>{p.week}주차</span><div>{p.me != null && <i style={{ width: `${(Math.abs(p.me - p.avg) / wide) * 48}%`, [p.me < p.avg ? 'right' : 'left']: '50%', background: `var(--${p.me < p.avg ? 'orange' : 'green'})` }} />}</div><span>{p.me == null ? <span className="note">없음</span> : sign(p.me - p.avg)}</span></div>))}</div>
    </div>
  );
}

function Line({ d }: { d: Point[] }) {
  const ref = useRef<SVGSVGElement>(null), [W, setW] = useState(0), H = 330;
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(e.contentRect.width)); ro.observe(ref.current!); return () => ro.disconnect(); }, []);
  const full = Math.max(...d.map((p) => p.full)), F = full || Math.ceil(Math.max(...d.map((p) => Math.max(p.me ?? 0, p.avg))) / 10) * 10 + 10;
  const x = (i: number) => (d.length > 1 ? 52 + (i * (W - 80)) / (d.length - 1) : W / 2), y = (n: number) => H - 28 - (n / F) * (H - 46);
  const path = (v: (p: Point) => number | null) => { let up = true; return d.map((p, i) => { const n = v(p); if (n == null) { up = true; return ''; } const o = `${up ? 'M' : 'L'}${x(i)} ${y(n)}`; up = false; return o; }).join(''); };
  const lines = Array.from({ length: Math.floor(F / 10) + 1 }, (_, i) => i * 10);
  return (
    <svg ref={ref} className="trend" height={H} role="img" aria-label={d.map((p) => `${p.week}주차 ${p.me == null ? '없음' : f1(p.me)}`).join(', ')}>
      {W > 0 && <>
        {lines.map((g) => <g key={g}><path d={`M40 ${y(g)}H${W - 8}`} stroke="var(--line)" /><text x="34" y={y(g) + 4} textAnchor="end">{g}점</text></g>)}
        {full > 0 && <path d={`M40 ${y(full * PASS)}H${W - 8}`} stroke="light-dark(#ff3b30,#ff453a)" strokeWidth="2" />}
        <path d={path((p) => p.avg)} fill="none" stroke="var(--green)" strokeWidth="2.500" strokeDasharray="4 6" strokeLinecap="round" />
        <path d={path((p) => p.me)} fill="none" stroke="var(--blue)" strokeWidth="3.500" strokeLinejoin="round" strokeLinecap="round" />
        {d.map((p, i) => <g key={p.week}><text x={x(i)} y={H - 6} textAnchor="middle">{p.week}주</text>{p.me != null && <><circle cx={x(i)} cy={y(p.me)} r="5" fill="var(--blue)" stroke="var(--card)" strokeWidth="2" /><text className="v" x={x(i)} y={Math.min(y(p.me), y(p.avg)) - 12} textAnchor="middle">{f1(p.me)}</text></>}</g>)}
      </>}
    </svg>
  );
}
