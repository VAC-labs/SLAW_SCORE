'use client';
import { useEffect, useRef } from 'react';
import type { Question } from '../lib/core';

export type Item = { week: number; no: number; me: number; max: number; qs: Question[] };

/** 문제 목록 창. 바깥을 누르거나 Esc 로 닫는다. */
export default function Modal({ title, items, onClose }: { title: string; items: Item[]; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!box.current?.open) box.current?.showModal(); }, []);
  return (
    <dialog ref={box} aria-labelledby="mt" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) box.current?.close(); }}>
      <div className="sheet num"><div className="lh"><h2 id="mt">{title}</h2><button className="pill" onClick={() => box.current?.close()}>닫기</button></div>
        {items.map((f) => (
          <article key={`${f.week}-${f.no}`}><h3>{f.week}주차 {f.no}번 <small className={f.me < f.max * 0.4 ? 'bad' : undefined}>{f.me.toFixed(1)} / {f.max}점</small></h3>
            {f.qs.length ? f.qs.map((q, i) => <div key={i}><p>{q.sub > 0 && `물음 ${q.sub}) `}{q.text}{q.sub > 0 && q.points > 0 && ` (${q.points}점)`}</p><p className="note">{[q.unit, q.part, q.type].filter(Boolean).join(' · ')}</p></div>) : <p className="note">문제 내용을 불러오지 못했습니다.</p>}
          </article>))}
      </div>
    </dialog>
  );
}
