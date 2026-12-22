// 개발 중에만 외부 주소를 테스트 서버로 돌린다. 배포본에서는 항상 원래 주소를 쓴다.
export function ext(url: string) {
  const fake = process.env.NODE_ENV !== 'production' ? process.env.FAKE_BASE : '';
  return fake ? url.replace(/^https:\/\//, `${fake}/`) : url;
}
export function env(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`환경변수 ${name} 이(가) 없습니다.`);
  return v;
}
/** 짧은 메모리 캐시. 동시에 들어온 요청은 한 번만 조회한다. */
export function cached<T>(ms: number, load: () => Promise<T>) {
  let at = 0, val: Promise<T> | null = null;
  return () => {
    if (!val || Date.now() - at > ms) {
      at = Date.now();
      const p = load();
      val = p;
      p.catch(() => { if (val === p) val = null; });
    }
    return val;
  };
}
