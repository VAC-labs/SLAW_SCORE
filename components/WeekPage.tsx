'use client';
import { useEffect, useState } from 'react';
import { PASS, type Kind, type Sheet, type Stat } from '../lib/core';
import type { MenuCourse, WeekView } from '../lib/data';

const f1 = (n: number) => n.toFixed(1);
const COLOR: Record<Kind, string> = { 문제: 'blue', 배포자료: 'green', '문제해설 및 배점표': 'orange', 예시답안: 'indigo', 채점평: 'pink', 최고답안: 'red', 보충자료: 'teal' };
type Get = <T>(url: string) => Promise<T>;

export default function WeekPage({ get, store, course, week }: { get: Get; store: Map<string, WeekView>; course: MenuCourse; week: number }) {
  const k = `${course.key}-${week}`;
  const [data, setData] = useState<WeekView | null>(store.get(k) ?? null), [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    get<WeekView>(`/api/week?c=${course.key}&w=${week}`).then((d) => { store.set(k, d); if (on) setData(d); }, (e: Error) => { if (on && !store.has(k)) setErr(e.message); });
    return () => { on = false; };
  }, [k]); // eslint-disable-line
  return (
    <>
      <div className="head"><div><h1>{course.name} {week}주차</h1><p className="note">감정평가이론(오성범 평가사)</p></div>
        {data?.sheet && <p className="count num"><b>{data.sheet.n}부 제출</b>온라인 {data.sheet.online}, 실강 {data.sheet.offline}</p>}</div>
      {err ? <section className="card full"><p className="big">{err}</p></section> : !data ? <section className="card full"><p className="note" role="status">불러오는 중입니다.</p></section> : (
        <div className="grid">
          {data.sheet ? <><Hist h={data.sheet.hist} /><Totals s={data.sheet} /></> : <section className="card full"><p className="big">답안을 채점하고 있습니다</p><p className="note">채점이 끝나면 전체 성적표가 이곳에 표시됩니다.</p></section>}
          <section className="card full"><h2>수업자료</h2><ul className="files">{data.files.map((f, i) => (
            <li key={i}><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" style={{ background: `var(--${COLOR[f.kind]})` }}><path d="M4 1.500h6.500L14 5v11.500H4zM7 8.500h4M7 12h4" /></svg><span>{f.label}</span>
              {f.id ? <a className="dl" href={`/api/file?id=${f.id}`} download aria-label={`${f.label} 다운로드`}>다운로드</a> : <em>{'note' in f && f.note}</em>}</li>))}</ul></section>
          {data.sheet && <List s={data.sheet} />}
        </div>)}
    </>
  );
}

function Hist({ h }: { h: Sheet['hist'] }) {
  const max = Math.max(...h.bins);
  return <section className="card half"><h2>점수 분포</h2><div className="hist num">{h.bins.map((n, i) => <div key={i}>{n}명<i style={{ height: `${(n / max) * 130}px` }} />{h.lo + i * h.step}~</div>)}</div></section>;
}

function Totals({ s }: { s: Sheet }) {
  const cols = [...s.stats, s.total];
  const row = (name: string, v: (x: Stat) => string) => <tr><th scope="row">{name}</th>{cols.map((c) => <td key={c.no}>{v(c)}</td>)}</tr>;
  return (
    <section className="card half"><h2>점수집계 <small>실강+온라인 통합</small></h2><div className="scroll"><table className="sumt num">
      <thead><tr><td />{cols.map((c) => <th key={c.no} scope="col">{c.no ? `문제${c.no}` : '합계'}</th>)}</tr></thead>
      <tbody>{row('배점', (c) => (c.max ? String(c.max) : '–'))}{row('최고점', (c) => f1(c.top))}{row('평균점', (c) => f1(c.avg))}{row('과락률', (c) => (c.fail == null ? '–' : `${Math.round(c.fail * 100)}%`))}</tbody></table></div></section>
  );
}

function List({ s }: { s: Sheet }) {
  const [q, setQ] = useState('');
  const key = q.trim().toLowerCase();
  const lines = s.lines.map((l, i) => ({ ...l, no: i + 1 })).filter((l) => !key || l.id.toLowerCase().includes(key) || l.code.includes(key));
  const low = (v: number, max: number) => (max && v < max * PASS ? 'low' : undefined);
  return (
    <section className="card full"><div className="lh"><h2>전체 성적</h2><input type="search" aria-label="아이디 또는 고유번호 찾기" placeholder="아이디 찾기" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <p className="key"><span className="k1">전체 1등, 실강 1등</span><span className="k2">과락(배점의 40% 미만)</span></p>
      <div className="scroll"><table className="list num"><thead><tr><th>번호</th><th className="id">아이디</th><th>고유번호</th><th>제출방법</th>{s.stats.map((c) => <th key={c.no}>문제{c.no}</th>)}<th>합계</th><th>석차</th></tr></thead>
        <tbody>{lines.map((l) => <tr key={l.no} className={l.first ? 'first' : undefined}><td>{l.no}</td><td className="id">{l.id}</td><td>{l.code}</td><td>{l.how}</td>{l.q.map((v, i) => <td key={i} className={low(v, s.stats[i].max)}>{f1(v)}</td>)}<td className={low(l.total, s.total.max)}><b>{f1(l.total)}</b></td><td>{l.rank}</td></tr>)}</tbody></table></div>
      {!lines.length && <p className="note none">찾는 아이디가 없습니다.</p>}
    </section>
  );
}
