'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MenuCourse, Trend, WeekView } from '../lib/data';
import Insight from './Insight';
import WeekPage from './WeekPage';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const Chart = () => <svg className="ico" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><rect x="1" y="10" width="4" height="7" rx="1" /><rect x="7" y="6" width="4" height="11" rx="1" /><rect x="13" y="1" width="4" height="16" rx="1" /></svg>;
const Bulb = () => <svg className="ico" viewBox="0 0 18 18" {...S} aria-hidden="true"><path d="M6.500 12.500C4.800 11.300 4 9.700 4 7.800a5 5 0 0110 0c0 1.900-.8 3.500-2.500 4.700zM7 15.500h4" /></svg>;
const Insta = () => <a className="insta" href="https://www.instagram.com/appraisaltheory/" target="_blank" rel="noopener" aria-label="인스타그램 appraisaltheory"><svg width="22" height="22" viewBox="0 0 22 22" {...S} aria-hidden="true"><rect x="2" y="2" width="18" height="18" rx="5.500" /><circle cx="11" cy="11" r="4.300" /><circle cx="16.200" cy="5.800" r=".6" fill="currentColor" /></svg></a>;
const Chev = () => <svg className="chev" viewBox="0 0 16 16" {...S} strokeWidth={2} aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>;

type View = { c: string; w: number } | 'insight';
const read = (h: string): View | null => { const m = /^#(\w+)-(\d+)$/.exec(h); return h === '#insight' ? 'insight' : m ? { c: m[1], w: +m[2] } : null; };

export default function Portal({ courses, done = () => location.reload() }: { courses: MenuCourse[]; done?: () => void }) {
  const first = courses.find((c) => c.weeks.length);
  const start: View = first ? { c: first.key, w: (first.weeks.filter((w) => w.scored).at(-1) ?? first.weeks[0]).week } : 'insight';
  const [view, setView] = useState<View>(start), [root, setRoot] = useState(true), [open, setOpen] = useState(''), [menu, setMenu] = useState(false);
  const [trend, setTrend] = useState<{ id: string; list: Trend[] } | null>(null);
  const burger = useRef<HTMLButtonElement>(null), side = useRef<HTMLElement>(null), store = useRef(new Map<string, WeekView>());

  useEffect(() => {
    const go = () => {
      const v = read(location.hash);
      const ok = v === 'insight' || (v && courses.some((c) => c.key === v.c && c.weeks.some((w) => w.week === v.w)));
      setView(ok ? v! : start);
      if (ok && v !== 'insight') setOpen(v!.c);
      setMenu(false); scrollTo(0, 0);
    };
    if (location.hash) go();
    addEventListener('hashchange', go);
    return () => removeEventListener('hashchange', go);
  }, []); // eslint-disable-line
  useEffect(() => {
    if (!menu) return;
    side.current?.querySelector('button')?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); burger.current?.focus(); } };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [menu]);

  const get = useCallback(async <T,>(url: string): Promise<T> => {
    const r = await fetch(url);
    if (r.status === 401) { done(); throw new Error('다시 로그인하세요.'); }
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    return j as T;
  }, []); // eslint-disable-line
  const logout = async () => { await fetch('/api/logout', { method: 'POST' }).catch(() => {}); done(); };
  const course = view !== 'insight' ? courses.find((c) => c.key === view.c) : null;

  return (
    <div className={`app ${menu ? 'open' : ''}`}>
      <div className="mbar"><button ref={burger} aria-label="메뉴 열기" aria-expanded={menu} onClick={() => setMenu(true)}><svg width="22" height="16" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round"><path d="M2 2h18M2 8h18M2 14h18" /></svg></button><img src="/profile.png" width={30} height={30} alt="" /><span>감정평가이론 | 오성범 평가사</span><Insta /></div>
      <div className="shade" onClick={() => setMenu(false)} />
      <aside ref={side}>
        <div className="brand"><img src="/profile.png" width={44} height={44} alt="" /><p>감정평가이론<span>오성범 평가사</span></p><Insta /></div>
        <nav aria-label="메뉴">
          <button className="l1" aria-expanded={root} onClick={() => setRoot(!root)}><Chart />성적조회<Chev /></button>
          {root && <div className="sub">{courses.map((c) => (
            <div key={c.key}>
              <button className={c.weeks.some((w) => w.scored) ? 'l2' : 'l2 off'} aria-expanded={open === c.key} onClick={() => setOpen(open === c.key ? '' : c.key)}>{c.name}<Chev /></button>
              {open === c.key && <div className="sub">
                {c.weeks.map((w) => <a key={w.week} className={w.scored ? 'l3' : 'l3 off'} href={`#${c.key}-${w.week}`} onClick={() => setMenu(false)} aria-current={view !== 'insight' && view.c === c.key && view.w === w.week ? 'page' : undefined}>{w.week}주차{!w.scored && <em>채점 중</em>}</a>)}
                {!c.weeks.length && <p className="note none">개강 후 주차가 열립니다.</p>}
              </div>}
            </div>))}</div>}
          <hr />
          <a className="l1 in" href="#insight" onClick={() => { setMenu(false); setTrend(null); }} aria-current={view === 'insight' ? 'page' : undefined}><Bulb />인사이트</a>
        </nav>
        <hr />
        <button className="out" onClick={logout}>로그아웃</button>
      </aside>
      <main className="view">
        {view === 'insight' ? <Insight courses={courses.filter((c) => c.weeks.some((w) => w.scored))} get={get} found={trend} setFound={setTrend} /> : course && <WeekPage key={`${view.c}-${view.w}`} get={get} store={store.current} course={course} week={view.w} />}
      </main>
    </div>
  );
}
