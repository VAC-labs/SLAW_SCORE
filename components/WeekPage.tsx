'use client';
import { useEffect, useRef, useState } from 'react';
import { PASS, type Line, type Sheet, type Stat } from '../lib/core';
import type { MenuCourse, WeekView } from '../lib/data';
import Talk from './Talk';

const f1 = (n: number) => n.toFixed(1);
type Get = <T>(url: string) => Promise<T>;

export default function WeekPage({ get, store, course, week }: { get: Get; store: Map<string, WeekView>; course: MenuCourse; week: number }) {
  const k = `${course.key}-${week}`;
  const [data, setData] = useState<WeekView | null>(store.get(k) ?? null), [err, setErr] = useState(''), [q, setQ] = useState('');
  const chart = useRef<HTMLElement>(null);
  useEffect(() => {
    let on = true;
    get<WeekView>(`/api/week?c=${course.key}&w=${week}`).then((d) => { store.set(k, d); if (on) setData(d); }, (e: Error) => { if (on && !store.has(k)) setErr(e.message); });
    return () => { on = false; };
  }, [k]); // eslint-disable-line
  return (
    <>
      <div className="head"><h1>{course.name} {week}주차</h1>
        {data?.sheet && <p className="count num"><b>{data.sheet.n}부 제출</b>온라인 {data.sheet.online}, 실강 {data.sheet.offline}</p>}</div>
      {err ? <section className="card full"><p className="big">{err}</p></section> : !data ? <section className="card full"><p className="note" role="status">불러오는 중입니다.</p></section> : (
        <div className="grid">
          {data.sheet ? <><Hist h={data.sheet.hist} mark={pick(data.sheet.lines, q)?.total ?? null} box={chart} /><Totals s={data.sheet} talk={data.failTalk} /></> : <section className="card full"><p className="big">답안을 채점하고 있습니다</p><p className="note">채점이 끝나면 전체 성적표가 이곳에 표시됩니다.</p></section>}
          {data.best && <section className="card full"><h2>최고답안</h2><ul className="files">{data.best.rows.map((f, i) => (
            <li key={i}><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d="M4 1.500h6.500L14 5v11.500H4zM7 8.500h4M7 12h4" /></svg><span>{f.kind} <small>{f.who}</small></span>
              {f.file ? <a className="dl" href={`/api/file?id=${f.file}`} download aria-label={`${f.kind} 최고답안 다운로드`}>다운로드</a> : <em>준비 중</em>}</li>))}</ul>{data.best.onTime && <p className="tip">{course.name} {week}주차는 시간 외 제출 답안을 빼고 최고답안을 선정했습니다.</p>}{data.best.talk && <Talk small>{data.best.talk}</Talk>}</section>}
          {data.sheet && <List s={data.sheet} a={data.answers} q={q} setQ={setQ} toChart={() => chart.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })} />}
        </div>)}
    </>
  );
}

const match = (l: Line, key: string) => l.id.toLowerCase().includes(key) || l.code.includes(key);
/** 검색어로 한 사람을 정할 수 있을 때만 그 줄을 돌려준다. */
function pick(lines: Line[], q: string): Line | null {
  const key = q.trim().toLowerCase();
  if (!key) return null;
  const same = lines.filter((l) => l.id.toLowerCase() === key || l.code === key), hit = same.length ? same : lines.filter((l) => match(l, key));
  return hit.length === 1 ? hit[0] : null;
}

function Hist({ h, mark, box }: { h: Sheet['hist']; mark: number | null; box: React.RefObject<HTMLElement | null> }) {
  const max = Math.max(...h.bins), n = h.bins.length, every = Math.ceil(n / 5);
  const at = mark == null ? -1 : Math.floor((mark - h.lo) / h.step);
  return (
    <section className="card half" ref={box}><h2>점수 분포 {mark != null && <small className="here">검색한 아이디 {f1(mark)}점</small>}</h2>
      <div className="hist num" role="img" aria-label={h.bins.map((c, i) => `${h.lo + i * h.step}점 이상 ${h.lo + (i + 1) * h.step}점 미만 ${c}명`).join(', ')}>
        {h.bins.map((c, i) => <div key={i} className={i === at ? 'on' : undefined}>{c || ''}<i style={{ height: `${(c / max) * 134}px` }} /></div>)}
      </div>
      <div className="ticks num" aria-hidden="true">{h.bins.map((_, i) => i).concat(n).filter((i) => i % every === 0).map((i) => <span key={i} style={{ left: `${(i / n) * 100}%` }}>{h.lo + i * h.step}점</span>)}</div></section>
  );
}

function Totals({ s, talk }: { s: Sheet; talk: string }) {
  const cols = [...s.stats, s.total];
  const row = (name: string, v: (x: Stat) => string, tone?: string) => <tr className={tone}><th scope="row">{name}</th>{cols.map((c) => <td key={c.no}>{v(c)}</td>)}</tr>;
  return (
    <section className="card half"><h2>점수집계</h2><div className="scroll"><table className="sumt num">
      <thead><tr><td />{cols.map((c) => <th key={c.no} scope="col">{c.no ? `문제${c.no}` : '합계'}</th>)}</tr></thead>
      <tbody>{row('배점', (c) => (c.max ? String(c.max) : '–'))}{row('최고점', (c) => f1(c.top), 'top')}{row('평균점', (c) => f1(c.avg))}{row('과락률', (c) => (c.fail == null ? '–' : `${Math.round(c.fail * 100)}%`), 'fail')}</tbody></table></div>{talk && <Talk small>{talk}</Talk>}</section>
  );
}

function List({ s, a, q, setQ, toChart }: { s: Sheet; a: WeekView['answers']; q: string; setQ: (v: string) => void; toChart: () => void }) {
  const key = q.trim().toLowerCase();
  const lines = s.lines.map((l, i) => ({ ...l, no: i + 1 })).filter((l) => !key || match(l, key));
  const ask = !!a?.open && a.ready, lost = ask && s.lines.some((l) => l.how === '실강' && !l.file);
  const low = (v: number, max: number) => (max && v < max * PASS ? 'low' : undefined);
  return (
    <section className="card full"><div className="lh"><h2>전체 성적</h2><input type="search" aria-label="아이디 또는 고유번호 찾기" placeholder="아이디 찾기" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {pick(s.lines, q) && <button className="go" onClick={toChart}>점수 분포에서 위치 보기</button>}
      <p className="key"><span className="k1">전체 1등, 실강 1등</span><span className="k2">과락(배점의 40% 미만)</span></p>
      {a && (a.open ? <p className="tip"><b>실강 첨삭답안은 {a.until}까지만 받을 수 있습니다.</b> 게시일부터 2주 동안만 열리니 가급적 빨리 내려받아 주세요.{lost && ' 물음표는 첨삭답안 파일이 아직 연결되지 않은 답안입니다. 카카오톡으로 문의해 주세요.'}</p>
        : <p className="tip">실강 첨삭답안은 다운로드 기간(게시일부터 2주)이 {a.until}에 끝났습니다.</p>)}
      <div className="scroll"><table className="list num"><thead><tr><th>번호</th><th className="id">아이디</th><th>고유번호</th><th>제출방법</th>{s.stats.map((c) => <th key={c.no}>문제{c.no}</th>)}<th>합계</th><th>석차</th><th>첨삭답안</th></tr></thead>
        <tbody>{lines.map((l) => <tr key={l.no} className={l.first ? 'first' : undefined}><td>{l.no}</td><td className="id">{l.id}</td><td>{l.code}</td><td>{l.how}</td>{l.q.map((v, i) => <td key={i} className={low(v, s.stats[i].max)}>{f1(v)}</td>)}<td className={low(l.total, s.total.max)}><b>{f1(l.total)}</b></td><td>{l.rank}</td><td className="ans">{l.file ? <a href={`/api/file?id=${l.file}`} download aria-label={`${l.id || l.code} 첨삭답안 다운로드`} title="첨삭답안 다운로드"><svg viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d="M5 3h11.200L21 7.800V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM7.500 5v4.500h7.500V5h-2v3h-2.200V5zM7 13v6h10v-6z" /></svg></a> : l.how === '실강' && (ask ? <span className="lost" role="img" aria-label="첨삭답안 파일이 연결되지 않음" title="첨삭답안 파일이 아직 연결되지 않았습니다"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9.500 9.500a2.500 2.500 0 1 1 3.600 2.300c-.700.400-1.100.900-1.100 1.700" /><path d="M12 16.500v.010" /></svg></span> : <span className="note">–</span>)}</td></tr>)}</tbody></table></div>
      {!lines.length && <p className="note none">찾는 아이디가 없습니다.</p>}
    </section>
  );
}
