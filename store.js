/* สมุดเทรดหนึ่งคน: เก็บสำเนาในหน่วยความจำ แล้วเขียนเฉพาะรายการที่เปลี่ยนผ่าน driver
   driver.read() -> {profile, periods, trades}
   driver.commit([['set', collection, id, data] | ['del', collection, id]])  collection '' = เอกสารของผู้ใช้ */

/* [รหัส, สินค้า, ตัวคูณ, ค่าคอมก่อน VAT ต่อข้าง, สัดส่วนของมูลค่าต่อข้าง]
   ตัวคูณ: tfex.co.th  ค่าคอม: ประกาศบัวหลวง ออนไลน์ ขั้นแรก มีผล 1 ส.ค. 2569 */
export const PRODUCTS = [
  ['S50', 'SET50 Index Futures', 200, 78.1],
  ['S50C', 'SET50 Index Call Options', 200, 76.1],
  ['S50P', 'SET50 Index Put Options', 200, 76.1],
  ['BANK', 'Sector Index Futures: BANK', 1000, 182.1],
  ['ICT', 'Sector Index Futures: ICT', 1000, 45.6],
  ['ENERG', 'Sector Index Futures: ENERG', 10, 91.1],
  ['COMM', 'Sector Index Futures: COMM', 10, 91.1],
  ['FOOD', 'Sector Index Futures: FOOD', 10, 45.6],
  ['SSF', 'Single Stock Futures ราคาไม่เกิน 100 บาท', 1000, 0.51, 0.0009],
  ['SSF100', 'Single Stock Futures ราคาเกิน 100 บาท', 1000, 5.1, 0.0009],
  ['GF10', 'Gold Futures 10 บาททองคำ', 10, 89.1],
  ['GF', 'Gold Futures 50 บาททองคำ', 50, 445.1],
  ['GO', 'Gold Online Futures', 300, 178.1],
  ['MGO', 'Mini Gold Online Futures', 30, 18],
  ['SVF', 'Silver Online Futures', 3000, 45.1],
  ['GD', 'Gold-D 100 กรัม', null, 45.6],
  ['USD', 'USD/THB Futures', 1000, 10.1],
  ['USDC', 'USD/THB Call Options', 1000, 10.1],
  ['USDP', 'USD/THB Put Options', 1000, 10.1],
  ['EUR', 'EUR/THB Futures', 1000, 10.1],
  ['JPY', 'JPY/THB Futures (ราคาต่อ 100 เยน)', 1000, 10.1],
  ['EURUSD', 'EUR/USD Futures', 30000, 10.1],
  ['USDJPY', 'USD/JPY Futures', 300, 10.1],
  ['JRF', 'Japanese Rubber Futures', 300, 40],
  ['RSS3', 'RSS3 Futures ยางแผ่นรมควัน', 5000, 245],
  ['RSS3D', 'RSS3D Futures ยางแผ่นรมควัน', 5000, 245],
  ['TGB5', '5Y Gov Bond Futures (ราคาต่อ 100 บาท)', 10000, 55.1]
].map(([k, name, mult, fee, pct]) => ({ k, name, mult, fee, pct: pct ?? null }));

export const GD_OUNCES = 3.2148;
const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 20);
const numOrNull = v => (v === '' || v == null ? null : Number(v));
const clean = s => String(s ?? '').trim();

/* แถวแบบ A–K ของสมุดเทรด: วันที่ สินทรัพย์ ซีรีส์ ฝั่ง จำนวน เปิด ปิด TP SL ออกตาม หมายเหตุ */
const toRow = t => [t.date, t.asset, t.series, t.side, t.qty, t.open, t.close ?? '', t.tp ?? '', t.sl ?? '', t.exit, t.note];
const toTrade = (period, v, created) => ({
  period, date: v[0], asset: clean(v[1]).toUpperCase(), series: clean(v[2]).toUpperCase().slice(0, 20), side: v[3],
  qty: Number(v[4]), open: Number(v[5]), close: numOrNull(v[6]), tp: numOrNull(v[7]), sl: numOrNull(v[8]),
  exit: clean(v[9]).slice(0, 20), note: clean(v[10]).slice(0, 2000), created
});

export function createStore(driver) {
  let st = null, removed = new Map();

  const commit = async ops => {
    await driver.commit(ops);
    for (const [op, col, id, data] of ops) {
      if (col === '') st.profile = op === 'del' ? null : data;
      else if (op === 'del') st[col].delete(id);
      else st[col].set(id, data);
    }
    return shape();
  };
  const periods = () => [...st.periods].sort((a, b) => a[1].order - b[1].order);
  const periodId = name => {
    const p = periods().find(([, d]) => d.name === name);
    if (!p) throw Error('ไม่พบเดือน ' + name);
    return p[0];
  };
  const checkName = (name, except) => {
    name = clean(name);
    if (!name || name.length > 60) throw Error('ใส่ชื่อเดือนไม่เกิน 60 ตัวอักษร');
    if (name === '*' || periods().some(([id, d]) => d.name === name && id !== except)) throw Error('มีเดือนชื่อนี้แล้ว');
    return name;
  };
  const shape = () => {
    if (!st.profile) return { setup: true };
    const p = st.profile;
    return {
      vat: p.vat, sides: p.sides, fx: p.fx,
      products: p.products.map(x => [x.k, x.name, x.k === 'GD' ? (p.fx ? GD_OUNCES * p.fx : null) : x.mult, x.fee, x.pct]),
      tabs: periods().map(([id, d]) => {
        const list = [...st.trades].filter(([, t]) => t.period === id)
          .sort((a, b) => (a[1].date < b[1].date ? -1 : a[1].date > b[1].date ? 1 : a[1].created - b[1].created));
        return { name: d.name, cap: d.cap, ids: list.map(x => x[0]), grid: list.map(x => toRow(x[1])) };
      })
    };
  };
  const nextOrder = () => Math.max(0, ...[...st.periods.values()].map(d => d.order)) + 1;

  return {
    async load() {
      const raw = await driver.read();
      st = { profile: raw.profile, periods: new Map(raw.periods), trades: new Map(raw.trades) };
      return shape();
    },
    setup(name, cap) {
      const ops = [];
      if (!st.periods.size) ops.push(['set', 'periods', newId(), { name: checkName(name), cap, order: 1 }]);
      ops.push(['set', '', '', { vat: 0.07, sides: 2, fx: null, products: PRODUCTS, created: Date.now() }]);
      return commit(ops);
    },
    save(tab, id, vals) {
      const created = st.trades.get(id)?.created ?? removed.get(id) ?? Date.now();
      return commit([['set', 'trades', id || newId(), toTrade(periodId(tab), vals, created)]]);
    },
    del(tab, id) {
      removed.set(id, st.trades.get(id)?.created);
      return commit([['del', 'trades', id]]);
    },
    settings(tab, cap, vat, sides, fx, products) {
      const id = periodId(tab);
      return commit([['set', '', '', { ...st.profile, vat, sides, fx, products }], ['set', 'periods', id, { ...st.periods.get(id), cap }]]);
    },
    newTab(name, cap, rows = []) {
      const id = newId(), now = Date.now();
      return commit([['set', 'periods', id, { name: checkName(name), cap, order: nextOrder() }],
        ...rows.map((r, i) => ['set', 'trades', newId(), toTrade(id, r, now + i)])]);
    },
    renameTab(name, to) {
      const id = periodId(name);
      return commit([['set', 'periods', id, { ...st.periods.get(id), name: checkName(to, id) }]]);
    },
    delTab(name) {
      if (st.periods.size < 2) throw Error('ต้องมีอย่างน้อยหนึ่งเดือน');
      const id = periodId(name);
      return commit([...[...st.trades].filter(([, t]) => t.period === id).map(([k]) => ['del', 'trades', k]), ['del', 'periods', id]]);
    },
    wipe() {
      return commit([...[...st.trades.keys()].map(k => ['del', 'trades', k]), ...[...st.periods.keys()].map(k => ['del', 'periods', k]), ['del', '', '']]);
    }
  };
}

/* ข้อมูลสมมติสำหรับปุ่ม "ลองดูตัวอย่าง" เก็บในหน่วยความจำเท่านั้น */
export function sampleDriver() {
  const d = new Date(), y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0');
  const rows = [
    ['02', 'MGO', 'H27', 'LONG', 1, 4105, 4126, 4126, 4094, 'TP', 'ย่อมาแนวรับแล้วเด้ง'],
    ['03', 'S50', 'H27', 'SHORT', 1, 1042, 1045.5, 1030, 1045.5, 'SL', 'เข้าเร็วไป'],
    ['05', 'SSF', 'PTTH27', 'LONG', 2, 34.5, 35.25, 35.5, 34, 'Manual', 'งบออกดี'],
    ['09', 'GF10', 'G27', 'LONG', 1, 62000, 62150, 62200, 61900, 'Manual', ''],
    ['11', 'USD', 'H27', 'SHORT', 5, 33.6, 33.64, 33.5, 33.64, 'SL', 'สวนเทรนด์'],
    ['12', 'S50', 'H27', 'LONG', 1, 1038, 1044.2, 1048, 1034, 'Manual', 'แบ่งปิดก่อนข่าว'],
    ['16', 'MGO', 'H27', 'LONG', 2, 4110, 4131, 4131, 4098, 'TP', 'ตามแผน'],
    ['17', 'S50', 'H27', 'LONG', 1, 1043, null, 1052, 1039, '', 'รอปิด']
  ];
  return {
    read: async () => ({
      profile: { vat: 0.07, sides: 2, fx: null, products: PRODUCTS, created: 0 },
      periods: [['p1', { name: 'ตัวอย่าง', cap: 30000, order: 1 }]],
      trades: rows.map((r, i) => ['t' + i, toTrade('p1', [`${y}-${m}-${r[0]}`, ...r.slice(1)], i)])
    }),
    commit: async () => {}
  };
}
