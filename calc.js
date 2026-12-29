// DOM을 모르는 순수 계산. calc.test.js에서 검증한다.
export const num = (v) => (v === '' || v == null || !Number.isFinite(+v) || +v < 0 ? null : +v);

export function mins(t) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t ?? '');
  return m ? +m[1] * 60 + +m[2] : null;
}

export function overlaps(items) {
  const hit = new Set();
  for (const a of items) {
    for (const b of items) {
      if (a.id !== b.id && a.day === b.day && mins(a.start) < mins(b.end) && mins(b.start) < mins(a.end)) hit.add(a.id);
    }
  }
  return hit;
}

// rate: 100엔당 원. 가격이 없거나 환율 없는 엔화는 null.
export function toKRW(price, cur, rate) {
  const p = num(price);
  if (p === null) return null;
  if (cur !== 'JPY') return p;
  return num(rate) ? (p * rate) / 100 : null;
}

// 좋아요는 기기마다 like_<기기> 필드 하나. 동시에 눌러도 서로 덮지 않는다.
export const likes = (doc) => Object.keys(doc).filter((k) => k.startsWith('like_') && doc[k] === true).length;

export const slot = (t) => {
  const m = mins(t);
  return m < 660 ? '오전' : m < 840 ? '점심' : m < 1020 ? '오후' : m < 1260 ? '저녁' : '밤';
};
