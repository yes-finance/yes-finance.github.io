/* CSV ใช้คอลัมน์ A–K แบบเดียวกับชีต Trading Journal */
export const HEAD = ['วันที่', 'สินทรัพย์', 'ซีรีส์', 'Long/Short', 'จำนวนสัญญา', 'เปิดสถานะ', 'ปิดสถานะ', 'Take Profit', 'Cut Loss', 'ออกตาม', 'หมายเหตุ'];

export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/* คืนแถวที่พร้อมบันทึก หรือโยนข้อผิดพลาดที่บอกเลขแถว */
export function readTrades(text, num, parseDate) {
  const all = parseCsv(text), start = all.findIndex(r => r[0]?.trim() === HEAD[0]);
  if (start < 0) throw Error('ไม่พบหัวตาราง วันที่ ในไฟล์ CSV');
  const year = +(all.map(r => r[0]?.match(/\/(\d{4})$/)?.[1]).find(Boolean) || new Date().getFullYear()), out = [];
  all.slice(start + 1).forEach((r, i) => {
    if (!r[1]?.trim()) return;
    const bad = what => { throw Error(`แถว ${start + i + 2}: ${what}`); };
    const date = parseDate(r[0], year), side = (r[3] || '').trim().toUpperCase(), n = [4, 5, 6, 7, 8].map(j => num(r[j]));
    if (!date) bad('วันที่ไม่ถูกต้อง');
    if (side !== 'LONG' && side !== 'SHORT') bad('ต้องเป็น Long หรือ Short');
    if (!(n[0] > 0)) bad('จำนวนสัญญาไม่ถูกต้อง');
    if (n[1] == null) bad('ไม่มีราคาเปิด');
    [6, 7, 8].forEach((j, k) => { if (r[j]?.trim() && n[k + 2] == null) bad(HEAD[j] + ' ไม่ใช่ตัวเลข'); });
    out.push([date, r[1], r[2] || '', side, ...n.map(v => v ?? ''), r[9] || '', r[10] || '']);
  });
  return out;
}

export function writeCsv(rows) {
  const cell = v => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; /* กันสูตรแฝงเมื่อเปิดใน Excel */
    return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  };
  return '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
