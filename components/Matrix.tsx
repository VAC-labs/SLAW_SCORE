import type { Point, Question } from '../lib/core';

const UNITS = ['감정평가의 기초', '부동산시장론', '부동산가격론', '감정평가 3방식', '물건별평가', '감정평가응용이론'];
const TYPES = ['기본', '관계', '관련', '비교', '영향', '사례'];
const LEVELS = [{ to: 0.4, name: '40% 미만(과락)' }, { to: 0.5, name: '40~50%' }, { to: 0.6, name: '50~60%' }, { to: 9, name: '60% 이상' }];
const percent = (c: { got: number; all: number }) => Math.round((c.got / c.all) * 100);
const level = (p: number) => LEVELS.findIndex((l) => p < l.to * 100) + 1;
const brief = (part: string) => part.replace(/^(부동산시장의|부동산가격의?|감정평가의|부동산의)\s*/, '') || '기타';
const order = (list: string[], v: string) => { const i = list.indexOf(v); return i < 0 ? list.length : i; };

/** 가로 단원, 세로 유형. 한 문제의 득점률을 소물음 배점만큼 나누어 각 칸에 더한다. */
export default function Matrix({ points, questions }: { points: Point[]; questions: Question[] | null }) {
  const head = <h3>단원·유형별 득점률</h3>;
  if (!questions?.length) return <div className="card full">{head}<p className="note">문제 정보를 불러오지 못했습니다.</p></div>;
  const cells = new Map<string, { got: number; all: number; where: Set<string> }>(), cols = new Map<string, { unit: string; part: string }>(), types = new Set<string>();
  for (const p of points) for (const it of p.items) {
    const qs = questions.filter((q) => q.week === p.week && q.no === it.no);
    for (const q of qs) {
      const col = `${q.unit}|${q.part}`, k = `${q.type}|${col}`, w = q.points || it.max / qs.length, c = cells.get(k) ?? { got: 0, all: 0, where: new Set<string>() };
      c.got += (it.me / it.max) * w; c.all += w; c.where.add(`${p.week}주차 ${it.no}번`);
      cells.set(k, c); cols.set(col, { unit: q.unit, part: q.part }); types.add(q.type);
    }
  }
  if (!cells.size) return null;
  const C = [...cols].sort(([, a], [, b]) => order(UNITS, a.unit) - order(UNITS, b.unit) || Number(!a.part) - Number(!b.part) || a.part.localeCompare(b.part, 'ko'));
  const kind = (t: string) => /\((.+)\)/.exec(t)?.[1] ?? '';
  const R = [...types].sort((a, b) => Number(a.startsWith('논술')) - Number(b.startsWith('논술')) || order(TYPES, kind(a)) - order(TYPES, kind(b)));
  const units = [...new Set(C.map(([, c]) => c.unit))];
  return (
    <div className="card full">{head}
      <p className="lv">{LEVELS.map((l, i) => <span key={l.name} className={`k${i + 1}`}>{l.name}</span>)}</p>
      <div className="scroll"><table className="mx">
        <thead><tr><td rowSpan={2} />{units.map((u) => <th key={u} scope="colgroup" colSpan={C.filter(([, c]) => c.unit === u).length}>{u}</th>)}</tr>
          <tr>{C.map(([k, c]) => <th key={k} scope="col" className="part">{brief(c.part)}</th>)}</tr></thead>
        <tbody>{R.map((t) => <tr key={t}><th scope="row">{t}</th>{C.map(([k]) => {
          const c = cells.get(`${t}|${k}`);
          return <td key={k}>{c && <div className={`k${level(percent(c))}`} title={[...c.where].join(', ')}><b>{percent(c)}%</b><small>{c.where.size}문제</small></div>}</td>;
        })}</tr>)}</tbody></table></div>
    </div>
  );
}
