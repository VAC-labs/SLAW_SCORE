'use client';
import { useState } from 'react';
import type { Point, Question } from '../lib/core';
import Modal, { type Item } from './Modal';

const UNITS = ['감정평가의 기초', '부동산시장론', '부동산가격론', '감정평가 3방식', '물건별평가', '감정평가응용이론'];
const TYPES = ['기본', '관계', '관련', '비교', '영향', '사례'];
const LEVELS = [{ to: 40, name: '40% 미만(과락)' }, { to: 50, name: '40~50%' }, { to: 60, name: '50~60%' }, { to: 999, name: '60% 이상' }];
const order = (list: string[], v: string) => { const i = list.indexOf(v); return i < 0 ? list.length : i; };
type Cell = { got: number; all: number; items: Map<string, Item> };
const percent = (c: Cell) => Math.round((c.got / c.all) * 100);
const level = (p: number) => LEVELS.findIndex((l) => p < l.to) + 1;

/** 가로 단원, 세로 유형. 한 문제의 득점률을 소물음 배점만큼 나누어 각 칸에 더한다. */
export default function Matrix({ points, questions }: { points: Point[]; questions: Question[] | null }) {
  const [open, setOpen] = useState<{ title: string; items: Item[] } | null>(null);
  const head = <h3>단원·유형별 득점률 MATRIX</h3>;
  if (!questions?.length) return <div className="card full">{head}<p className="note">문제 정보를 불러오지 못했습니다.</p></div>;
  const cells = new Map<string, Cell>(), cols = new Map<string, { unit: string; part: string }>(), types = new Set<string>();
  for (const p of points) for (const it of p.items) {
    if (it.me === 0) continue; // 0점은 풀지 않은 문제라 득점률에서 뺀다.
    const qs = questions.filter((q) => q.week === p.week && q.no === it.no);
    for (const q of qs) {
      const col = `${q.unit}|${q.part}`, k = `${q.type}|${col}`, w = q.points || it.max / qs.length, c = cells.get(k) ?? { got: 0, all: 0, items: new Map() };
      c.got += (it.me / it.max) * w; c.all += w;
      const key = `${p.week}-${it.no}`, item = c.items.get(key) ?? { week: p.week, ...it, qs: [] };
      item.qs.push(q); c.items.set(key, item);
      cells.set(k, c); cols.set(col, { unit: q.unit, part: q.part }); types.add(q.type);
    }
  }
  if (!cells.size) return null;
  const C = [...cols].sort(([, a], [, b]) => order(UNITS, a.unit) - order(UNITS, b.unit) || Number(!a.part) - Number(!b.part) || a.part.localeCompare(b.part, 'ko'));
  const kind = (t: string) => /\((.+)\)/.exec(t)?.[1] ?? '';
  const R = [...types].sort((a, b) => Number(a.startsWith('논술')) - Number(b.startsWith('논술')) || order(TYPES, kind(a)) - order(TYPES, kind(b)));
  const units = [...new Set(C.map(([, c]) => c.unit))];
  return (
    <div className="card full">{head}<p className="note">색이 있는 칸을 누르면 해당 문제를 볼 수 있습니다.</p>
      <p className="lv">{LEVELS.map((l, i) => <span key={l.name} className={`k${i + 1}`}>{l.name}</span>)}</p>
      <div className="scroll"><table className="mx">
        <thead><tr><td rowSpan={2} />{units.map((u) => <th key={u} scope="colgroup" colSpan={C.filter(([, c]) => c.unit === u).length}>{u}</th>)}</tr>
          <tr>{C.map(([k, c]) => <th key={k} scope="col" className="part">{c.part || '기타'}</th>)}</tr></thead>
        <tbody>{R.map((t) => <tr key={t}><th scope="row">{t}</th>{C.map(([k, col]) => {
          const c = cells.get(`${t}|${k}`), part = col.part || '기타';
          return <td key={k}>{c && <button className={`k${level(percent(c))}`} aria-label={`${col.unit} ${part}, ${t}, 득점률 ${percent(c)}%, ${c.items.size}문제 보기`} onClick={() => setOpen({ title: `${part} · ${t}`, items: [...c.items.values()] })}><b>{percent(c)}%</b><small>{c.items.size}문제</small></button>}</td>;
        })}</tr>)}</tbody></table></div>
      {open && <Modal {...open} onClose={() => setOpen(null)} />}
    </div>
  );
}
