// air.md에서 옮긴 항공편 (1인 왕복, 위탁 수하물 kg). 2026-12-17 기준이며 가격은 바뀔 수 있다.
const f = (date, out, back, price, kg = 15) => ({ date: `2027-01-${date}`, out, back, price, kg,
  arrive: out.slice(-5), depart: back.slice(-11, -6) });

export const FLIGHTS = {
  osaka: [
    f('03', '에어서울 13:10~15:00', '제주항공 13:05~15:15', 360000),
    f('03', '진에어 15:05~16:50', '진에어 10:50~13:05', 340000),
    f('03', '이스타 15:05~17:00', '이스타 12:55~14:55', 350000),
    f('04', '트리니티 12:10~14:10', '트리니티 15:40~17:55', 370000),
    f('04', '이스타 15:05~17:00', '제주항공 12:00~14:05', 360000),
    f('05', '이스타 15:05~17:00', '이스타 11:50~13:50', 370000),
  ],
  takamatsu: [f('03', '진에어 14:10~15:50', '진에어 16:50~18:35', 330000)],
  fukuoka: [
    f('03', '진에어 14:30~15:55', '진에어 14:40~16:10', 420000),
    f('04', '제주항공 10:30~12:00', '트리니티 12:45~14:20', 440000),
    f('04', '트리니티 17:50~19:20', '이스타 11:30~12:50', 360000),
  ],
  tokyo: [f('03', '에티오피아 17:00~19:25', '에티오피아 20:30~22:55', 350000, 23)],
};

const AIRPORT = { osaka: 'KIX', takamatsu: 'TAK', fukuoka: 'FUK', tokyo: 'NRT' };

export const flightFields = (city, x) => ({
  flight: String(x.price), arrive: x.arrive, depart: x.depart, airport: AIRPORT[city], checked: '2026-12-17',
});

// 직접 고르기 전에는 도시별 최저가 항공편을 쓴다.
export const SEED = Object.fromEntries(Object.entries(FLIGHTS).map(([city, list]) =>
  [city, flightFields(city, list.reduce((a, b) => (b.price < a.price ? b : a)))]));
