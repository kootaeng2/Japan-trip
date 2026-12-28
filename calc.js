// DOM을 모르는 순수 계산. calc.test.js에서 검증한다.
export const CITY_REQUIRED = {
  flight: '왕복 항공권', arrive: '가는 편 도착', depart: '오는 편 출발', hotel: '숙소 1박', rooms: '객실 수',
  transfer: '공항 교통비', transferMin: '공항 이동 시간', local: '현지 교통비', food: '식비',
  admission: '입장·체험비',
};

export const num = (v) => (v === '' || v == null || !Number.isFinite(+v) || +v < 0 ? null : +v);

export function mins(t) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t ?? '');
  return m ? +m[1] * 60 + +m[2] : null;
}

export const missing = (city) => Object.keys(CITY_REQUIRED)
  .filter((k) => (k === 'arrive' || k === 'depart' ? mins(city[k]) : num(city[k])) === null)
  .map((k) => CITY_REQUIRED[k]);

export const lodgingShare = (city, people) =>
  num(city.hotel) === null || num(city.rooms) === null ? null : (+city.hotel * +city.rooms * 3) / people;

export function costParts(city, people) {
  return {
    항공: +city.flight,
    숙박: lodgingShare(city, people),
    공항교통: +city.transfer,
    현지교통: +city.local * 4,
    식비: +city.food * 4,
    입장체험: +city.admission,
  };
}

export function activeMinutes(city) {
  const OPEN = 8 * 60, CLOSE = 22 * 60, move = +city.transferMin;
  const first = CLOSE - Math.max(OPEN, mins(city.arrive) + 60 + move);
  const last = Math.min(CLOSE, mins(city.depart) - 120 - move) - OPEN;
  return Math.max(0, first) + (CLOSE - OPEN) * 2 + Math.max(0, last);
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

export const slot = (t) => {
  const m = mins(t);
  return m < 660 ? '오전' : m < 840 ? '점심' : m < 1020 ? '오후' : m < 1260 ? '저녁' : '밤';
};
