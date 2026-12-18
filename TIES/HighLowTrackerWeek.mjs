// HighLowTrackerWeek.mjs
// ดึงราคาหุ้นรายสัปดาห์จาก Yahoo Finance ดูตามเดือน/สัปดาห์ได้ และบันทึกเป็น CSV + JSON
//
// วิธีใช้:
//   node Run.mjs AMZN              -> 8 สัปดาห์ล่าสุด + ราคาล่าสุด
//   node Run.mjs AMZN 2025-03      -> ทุกสัปดาห์ของเดือน มีนาคม 2025
//   node Run.mjs AMZN 2025-03 2    -> สัปดาห์ที่ 2 ของเดือน มีนาคม 2025
//   node Run.mjs AMZN 5            -> ย้อนหลัง 5 ปี ทั้งหมด (สรุปสูงสุด/ต่ำสุด)

import YahooFinance from 'yahoo-finance2';
import { writeFile, mkdir } from 'node:fs/promises';
import readline from 'node:readline/promises';

const yahooFinance = new YahooFinance();

// ---------- อ่านค่าที่พิมพ์มา ----------
let symbol = (process.argv[2] ?? '').toUpperCase();
let arg2 = process.argv[3];
let arg3 = process.argv[4];

// ถ้ารันโดยไม่ใส่อะไรต่อท้าย ให้ถามทีละข้อ
if (process.argv.length <= 2) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  symbol = (await rl.question('ชื่อหุ้น (กด Enter = AMZN): ')).trim().toUpperCase();
  const y = (await rl.question('ปี ค.ศ. เช่น 2025 (กด Enter = ดูข้อมูลล่าสุด): ')).trim();
  if (y) {
    const m = (await rl.question('เดือน 1-12: ')).trim();
    arg2 = `${y}-${m.padStart(2, '0')}`;
    const w = (await rl.question('สัปดาห์ที่ (กด Enter = ดูทุกสัปดาห์ของเดือน): ')).trim();
    arg3 = w || undefined;
  }
  rl.close();
}
symbol = symbol || 'AMZN';

let month = null; // รูปแบบ YYYY-MM
let years = null; // จำนวนปีย้อนหลัง
if (arg2 && /^\d{4}-\d{2}$/.test(arg2)) {
  month = arg2;
} else if (arg2 && /^\d{1,2}$/.test(arg2)) {
  years = Number(arg2);
} else if (arg2) {
  console.error('รูปแบบไม่ถูกต้อง: เดือนต้องเป็น YYYY-MM เช่น 2025-03 หรือใส่จำนวนปีเป็นตัวเลข');
  process.exit(1);
}
const weekNo = arg3 ? Number(arg3) : null;

const fmt = (d) => d.toISOString().slice(0, 10);
const DAY = 24 * 60 * 60 * 1000;

// ---------- กำหนดช่วงเวลาที่จะดึง ----------
const now = new Date();
let period1;
let period2 = now;

if (month) {
  const [y, m] = month.split('-').map(Number);
  period1 = new Date(Date.UTC(y, m - 1, 1) - 8 * DAY);
  period2 = new Date(Math.min(Date.UTC(y, m, 1) + 8 * DAY, now.getTime()));
} else if (years) {
  period1 = new Date(now);
  period1.setFullYear(period1.getFullYear() - years);
} else {
  period1 = new Date(now.getTime() - 120 * DAY); // เผื่อไว้พอสำหรับ 8 สัปดาห์ล่าสุด
}

async function main() {
  console.log(`กำลังดึงข้อมูล ${symbol} รายสัปดาห์ ${fmt(period1)} ถึง ${fmt(period2)} ...`);

  const result = await yahooFinance.chart(symbol, {
    period1,
    period2,
    interval: '1wk',
  });

  const rows = result.quotes
    .filter((q) => q.high != null && q.low != null)
    .map((q) => ({
      weekStart: fmt(new Date(q.date)),
      open: q.open,
      high: q.high,
      low: q.low,
      close: q.close,
      volume: q.volume ?? null,
    }));

  if (rows.length === 0) throw new Error('ไม่พบข้อมูลราคา');

  // ---------- เลือกแถวที่ต้องการแสดง ----------
  let selected = rows;
  let label = 'ทั้งหมด';

  if (month) {
    // สัปดาห์ของเดือน = สัปดาห์ที่วันเริ่มต้น (วันจันทร์) ตกอยู่ในเดือนนั้น
    const inMonth = rows.filter((r) => r.weekStart.startsWith(month));
    if (inMonth.length === 0) throw new Error(`ไม่พบข้อมูลของเดือน ${month}`);

    if (weekNo) {
      const pick = inMonth[weekNo - 1];
      if (!pick) {
        throw new Error(`เดือน ${month} มี ${inMonth.length} สัปดาห์ ไม่มีสัปดาห์ที่ ${weekNo}`);
      }
      selected = [pick];
      label = `เดือน ${month} สัปดาห์ที่ ${weekNo}`;
    } else {
      selected = inMonth;
      label = `เดือน ${month}`;
    }
  } else if (!years) {
    selected = rows.slice(-8);
    label = '8 สัปดาห์ล่าสุด';
  }

  // ---------- แสดงผล ----------
  console.log(`\n=== ${symbol} : ${label} ===`);
  console.table(
    selected.map((r, i) => ({
      '#': i + 1,
      'เริ่มสัปดาห์ (จันทร์)': r.weekStart,
      เปิด: r.open?.toFixed(2),
      สูงสุด: r.high.toFixed(2),
      ต่ำสุด: r.low.toFixed(2),
      ปิด: r.close?.toFixed(2),
    }))
  );

  const highest = selected.reduce((a, b) => (b.high > a.high ? b : a));
  const lowest = selected.reduce((a, b) => (b.low < a.low ? b : a));
  const cur = result.meta.currency;

  console.log(`สูงสุด : ${highest.high.toFixed(2)} ${cur} (สัปดาห์เริ่ม ${highest.weekStart})`);
  console.log(`ต่ำสุด : ${lowest.low.toFixed(2)} ${cur} (สัปดาห์เริ่ม ${lowest.weekStart})`);

  if (result.meta.regularMarketPrice != null) {
    console.log(`ราคาล่าสุดตอนนี้ : ${result.meta.regularMarketPrice} ${cur}`);
  }

  // ---------- บันทึกไฟล์ ----------
  await mkdir('output', { recursive: true });
  const tag = month ? `${month}${weekNo ? `_w${weekNo}` : ''}` : years ? `${years}y` : 'latest';
  const base = `output/${symbol}_${tag}_weekly`;

  const summary = {
    symbol,
    currency: cur,
    interval: '1wk',
    label,
    highest: { price: highest.high, weekStart: highest.weekStart },
    lowest: { price: lowest.low, weekStart: lowest.weekStart },
    latestPrice: result.meta.regularMarketPrice ?? null,
  };

  await writeFile(`${base}.json`, JSON.stringify({ summary, data: selected }, null, 2));

  const header = Object.keys(selected[0]).join(',');
  const csv = [header, ...selected.map((r) => Object.values(r).join(','))].join('\n');
  await writeFile(`${base}.csv`, csv);

  console.log(`\nบันทึกแล้ว: ${base}.csv และ ${base}.json`);
  console.log('หมายเหตุ: สัปดาห์ปัจจุบันยังไม่จบ ราคาจึงยังเปลี่ยนได้');
}

main().catch((err) => {
  console.error('เกิดข้อผิดพลาด:', err.message);
  process.exit(1);
});
