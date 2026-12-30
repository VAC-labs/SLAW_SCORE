'use client';
import { useEffect, useRef, useState } from 'react';
import { PASS, failed, type Point } from '../lib/core';
import type { Trend } from '../lib/data';
import Matrix from './Matrix';
import Modal from './Modal';
import Talk from './Talk';

const f1 = (n: number) => n.toFixed(1);
const sign = (n: number) => { const t = f1(Math.abs(n)); return t === '0.0' ? t : `${n > 0 ? '+' : '-'}${t}`; };
const pct = (x: number) => `${Math.max(0, Math.min(1, x)) * 100}%`;
type Got = { id: string; list: Trend[] } | null;
type Hit = Point & { me: number; rank: number };
type Fail = { week: number; no: number; me: number; max: number };
const failsOf = (hit: Hit[]): Fail[] => hit.flatMap((p) => p.items.filter(failed).map((q) => ({ week: p.week, ...q })));

export default function Insight({ courses, get, found, setFound }: { courses: { key: string; name: string }[]; get: <T>(url: string) => Promise<T>; found: Got; setFound: (v: Got) => void }) {
  const [id, setId] = useState(found?.id ?? ''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [c, setC] = useState(found?.list[0]?.key ?? courses[0]?.key ?? '');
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
  const t = found?.list.find((x) => x.key === c), name = courses.find((x) => x.key === c)?.name ?? '';
  const say = err || (!found ? '아이디를 알려주시면 그동안의 성적을 정리해 드릴게요!' : t ? talk(t.points)
    : found.list.length ? `${name}에는 제출한 답안이 없어요. 위에서 다른 강의를 골라 보세요.` : `‘${found.id}’로 찾은 성적이 없어요. 성적표에 적힌 아이디와 같은지 확인해 주세요. ‘이메일’로 표시된 답안은 찾을 수 없어요.`);
  const done = !err && !!found?.list.length; // 조회에 성공하면 입력창을 치우고 결과만 보여준다.
  return (
    <div className={done ? 'insight' : 'insight ask'}>
      <div className="head ins"><div className="who"><h1>인사이트</h1>{done && <><span>{found!.id}</span><button className="pill" onClick={() => { setFound(null); setId(''); }}>다른 아이디</button></>}</div>
        {courses.length > 0 && <div className="seg" role="group" aria-label="강의 선택">{courses.map((x) => <button key={x.key} aria-pressed={x.key === c} onClick={() => setC(x.key)}>{x.name}</button>)}</div>}</div>
      <div className="mid">
        <div role="status"><Talk>{say}</Talk></div>
        {!done && <form className="find" onSubmit={find}><input id="who" type="search" aria-label="아이디 또는 고유번호" placeholder="아이디 또는 고유번호" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" value={id} onChange={(e) => setId(e.target.value)} /><button disabled={busy}>{busy ? '찾는 중' : '조회'}</button></form>}
      </div>
      {t && <Course key={`${found!.id}-${t.key}`} t={t} />}
    </div>
  );
}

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
  const fails = failsOf(hit).length, miss = points.length - hit.length;
  if (hit.some((p) => p.items.length)) out.push(fails ? `과락이 나온 문제가 ${fails}개 있으니 한 번 더 풀어 보면 좋겠어요.` : '과락 문제는 하나도 없어요!');
  if (miss) out.push(`답안을 내지 않은 ${miss}회분도 꼭 풀어 보세요.`);
  return out.join(' ');
}

function Course({ t }: { t: Trend }) {
  const [open, setOpen] = useState(false);
  const hit = t.points.filter((p): p is Hit => p.me != null);
  if (!hit.length) return null;
  const ratio = (p: Hit) => p.me / (p.full || 1), mixed = new Set(t.points.map((p) => p.full)).size > 1; // 만점이 다른 주차가 있으면 득점률로 견준다.
  const best = hit.reduce((a, b) => (ratio(b) > ratio(a) ? b : a)), first = hit.reduce((a, b) => (b.rank < a.rank ? b : a));
  const wide = Math.max(1, ...hit.map((p) => Math.abs(p.me - p.avg))), fails = failsOf(hit), asked = hit.reduce((a, p) => a + p.items.filter((q) => q.me > 0).length, 0); // 0점(안 푼 문제)은 세지 않는다.
  const ranks = hit.map((p) => p.rank), lo = Math.min(...ranks), hi = Math.max(...ranks), mine = hit.map((p) => p.me);
  return (
    <div className="grid num">
      <div className="tiles full"><div className="tl">
      <div className="card tile"><p>점수 분포</p><b>{f1(Math.min(...mine))}{hit.length > 1 && `~${f1(Math.max(...mine))}`}<small>점</small></b><Spread d={t.points} /></div>
      <div className="card tile"><p>답안 제출</p><b>{hit.length}<small> / {t.points.length}회</small></b>{hit.length < t.points.length && <span className="note">미제출: {t.points.filter((p) => p.me == null).map((p) => p.week).join(', ')}주차</span>}</div>
      </div><div className="tr">
      <div className="card tile"><p>석차 분포</p><b>{lo === hi ? lo : `${lo}~${hi}`}<small>등</small></b>
        <div className="scale flat" aria-hidden="true">{hit.map((p) => <i key={p.week} className="soft" style={{ left: pct(p.n > 1 ? 1 - (p.rank - 1) / (p.n - 1) : 1) }} />)}</div><span className="ends"><span>마지막</span><span>1등</span></span></div>
      <div className="card tile"><p>최고 석차</p><b>{first.rank}<small>등 / {first.n}명</small></b><span className="note">{first.week}주차</span></div>
      <div className="card tile"><p>최고 점수</p><b>{f1(best.me)}<small>점</small></b><span className="note">{best.week}주차{mixed && ` (${best.full}점 만점)`}</span></div>
      <div className="card tile"><p>과락 문제</p><b>{asked ? fails.length : '–'}{asked > 0 && <small> / {asked}문제</small>}</b>
        {fails.length > 0 && <div className="foot"><span className="note">{fails.slice(0, 2).map((f) => `${f.week}주차 ${f.no}번`).join(', ')}{fails.length > 2 && ` 외 ${fails.length - 2}개`}</span><button className="pill" onClick={() => setOpen(true)}>자세히 보기</button></div>}</div>
      </div></div>
      <div className="card wide"><h3>점수 추이</h3><p className="legend"><span className="me">점수</span><span className="av">평균</span><span className="ps">과락 기준</span></p><Line d={t.points} /></div>
      <div className="card gap"><h3>평균과의 차이</h3><p className="note">가운데 선이 평균입니다.</p>{t.points.map((p) => (
        <div className="diff" key={p.week}><span>{p.week}주차</span><div>{p.me != null && <i style={{ width: `${(Math.abs(p.me - p.avg) / wide) * 48}%`, [p.me < p.avg ? 'right' : 'left']: '50%', background: `var(--${p.me < p.avg ? 'mute' : 'blue'})` }} />}</div><span>{p.me == null ? <span className="note">없음</span> : sign(p.me - p.avg)}</span></div>))}</div>
      <Matrix points={t.points} questions={t.questions} />
      {open && <Modal title="과락 문제" onClose={() => setOpen(false)} items={fails.map((f) => ({ ...f, qs: t.questions?.filter((q) => q.week === f.week && q.no === f.no) ?? [] }))} />}
    </div>
  );
}

/** 주차마다 최저~최고를 세로 막대로, 평균을 가로선으로, 내 점수를 점으로 보여준다. */
function Spread({ d }: { d: Point[] }) {
  const max = Math.ceil(Math.max(...d.map((p) => p.top)) / 5) * 5, y = (n: number) => `${(n / max) * 100}%`;
  return (
    <>
      <div className="spread" role="img" aria-label={d.map((p) => `${p.week}주차 최저 ${f1(p.low)}, 평균 ${f1(p.avg)}, 최고 ${f1(p.top)}, 내 점수 ${p.me == null ? '없음' : f1(p.me)}`).join('. ')}>
        {d.map((p) => <div key={p.week} title={`${p.week}주차  최고 ${f1(p.top)} / 평균 ${f1(p.avg)} / 최저 ${f1(p.low)}${p.me == null ? '' : ` / 내 점수 ${f1(p.me)}`}`}><span><i style={{ bottom: y(p.low), height: y(p.top - p.low) }} /><u style={{ bottom: y(p.avg) }} />{p.me != null && <b style={{ bottom: y(p.me) }} />}</span><em>{p.week}<s>주</s></em></div>)}
      </div>
      <p className="legend small"><span className="dot">내 점수</span><span className="tick">평균</span><span className="rng">최저~최고</span></p>
    </>
  );
}

function Line({ d }: { d: Point[] }) {
  const ref = useRef<SVGSVGElement>(null), [W, setW] = useState(0), H = 330;
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(e.contentRect.width)); ro.observe(ref.current!); return () => ro.disconnect(); }, []);
  const full = Math.max(...d.map((p) => p.full)), F = full || Math.ceil(Math.max(...d.map((p) => Math.max(p.me ?? 0, p.avg))) / 10) * 10 + 10;
  const x = (i: number) => (d.length > 1 ? 52 + (i * (W - 80)) / (d.length - 1) : W / 2), y = (n: number) => H - 28 - (n / F) * (H - 46);
  const path = (v: (p: Point) => number | null) => { let up = true; return d.map((p, i) => { const n = v(p); if (n == null) { up = true; return ''; } const o = `${up ? 'M' : 'L'}${x(i)} ${y(n)}`; up = false; return o; }).join(''); };
  // 과락 기준은 그 주차 만점의 40%라서, 만점이 다른 주차에서는 선이 계단처럼 바뀐다.
  const limit = d.map((p, i) => `${i ? 'V' : 'M40 '}${y(p.full * PASS)}H${i < d.length - 1 ? (x(i) + x(i + 1)) / 2 : W - 8}`).join('');
  const lines = Array.from({ length: Math.floor(F / 10) + 1 }, (_, i) => i * 10);
  return (
    <svg ref={ref} className="trend" height={H} role="img" aria-label={d.map((p) => `${p.week}주차 ${p.me == null ? '없음' : f1(p.me)}`).join(', ')}>
      {W > 0 && <>
        {lines.map((g) => <g key={g}><path d={`M40 ${y(g)}H${W - 8}`} stroke="var(--line)" /><text x="34" y={y(g) + 4} textAnchor="end">{g}점</text></g>)}
        {full > 0 && <path d={limit} fill="none" stroke="light-dark(#ff3b30,#ff453a)" strokeWidth="2" />}
        <path d={path((p) => p.avg)} fill="none" stroke="var(--mute)" strokeWidth="2.500" strokeDasharray="4 6" strokeLinecap="round" />
        <path d={path((p) => p.me)} fill="none" stroke="var(--blue)" strokeWidth="3.500" strokeLinejoin="round" strokeLinecap="round" />
        {d.map((p, i) => <g key={p.week}><text x={x(i)} y={H - 6} textAnchor="middle">{p.week}주</text>{p.me != null && <><circle cx={x(i)} cy={y(p.me)} r="5" fill="var(--blue)" stroke="var(--card)" strokeWidth="2" /><text className="v" x={x(i)} y={p.me < p.avg ? y(p.me) + 22 : y(p.me) - 12} textAnchor="middle">{f1(p.me)}</text></>}</g>)}
      </>}
    </svg>
  );
}
