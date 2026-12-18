// amzn-tracker.js
// ติดตั้ง:  npm install yahoo-finance2
// ใน package.json ใส่  "type": "module"  (หรือเปลี่ยนนามสกุลไฟล์เป็น .mjs)
// รัน:      node amzn-tracker.js

import YahooFinance from "yahoo-finance2";
import { fileURLToPath } from "node:url";

// yahoo-finance2 v3 ต้องสร้าง instance ก่อน
// (ถ้าใช้ v2 ให้เปลี่ยนเป็น: import yahooFinance from "yahoo-finance2";)
const yahooFinance = new YahooFinance();

const SYMBOL = "AMZN";

/* ------------------------------------------------------------------
 * 1) ดูราคาปัจจุบัน
 * ------------------------------------------------------------------ */
export async function getCurrentPrice(symbol = SYMBOL) {
  const q = await yahooFinance.quote(symbol);
  return {
    symbol: q.symbol,
    name: q.shortName,
    price: q.regularMarketPrice,
    change: q.regularMarketChange,
    changePercent: q.regularMarketChangePercent,
    open: q.regularMarketOpen,
    high: q.regularMarketDayHigh,
    low: q.regularMarketDayLow,
    previousClose: q.regularMarketPreviousClose,
    currency: q.currency,
    marketState: q.marketState, // REGULAR, CLOSED, PRE, POST
    time: q.regularMarketTime,
  };
}

/* ------------------------------------------------------------------
 * 2) ดูราคาย้อนหลัง (ใช้ทำกราฟ)
 *    interval: "1d" (รายวัน) | "1wk" (รายสัปดาห์) | "1mo" (รายเดือน)
 * ------------------------------------------------------------------ */
export async function getHistoricalPrices(
  symbol = SYMBOL,
  { from, to = new Date(), interval = "1d" } = {}
) {
  // ถ้าไม่ระบุวันเริ่มต้น ให้ย้อนหลัง 1 ปี
  const period1 = from ?? new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);

  const result = await yahooFinance.chart(symbol, {
    period1,
    period2: to,
    interval,
  });

  return result.quotes
    .filter((r) => r.close != null) // ตัดวันที่ไม่มีข้อมูลออก
    .map((r) => ({
      date: r.date,
      open: r.open,
      high: r.high,
      low: r.low,
      close: r.close,
      volume: r.volume,
    }));
}

/* ------------------------------------------------------------------
 * 2.1) ดูราคาย้อนหลัง "ทั้งปี"
 *    - getYearPrices(2025)  -> 1 ม.ค. - 31 ธ.ค. 2025
 *    - ถ้าเป็นปีปัจจุบัน จะดึงถึงวันนี้
 *    - คืนค่า summary (ราคาสูงสุด/ต่ำสุดของปี, % เปลี่ยนแปลง) + data สำหรับวาดกราฟ
 * ------------------------------------------------------------------ */
export async function getYearPrices(year, symbol = SYMBOL, interval = "1d") {
  const from = new Date(Date.UTC(year, 0, 1));
  const endOfYear = new Date(Date.UTC(year, 11, 31, 23, 59, 59));
  const to = endOfYear > new Date() ? new Date() : endOfYear;

  const data = await getHistoricalPrices(symbol, { from, to, interval });
  if (data.length === 0) {
    throw new Error(`ไม่พบข้อมูลราคาของ ${symbol} ในปี ${year}`);
  }

  const first = data[0];
  const last = data[data.length - 1];
  const highest = data.reduce((a, b) => (b.high > a.high ? b : a));
  const lowest = data.reduce((a, b) => (b.low < a.low ? b : a));
  const diff = last.close - first.close;

  return {
    symbol,
    year,
    summary: {
      startDate: first.date,
      startPrice: Number(first.close.toFixed(2)),
      endDate: last.date,
      endPrice: Number(last.close.toFixed(2)),
      change: Number(diff.toFixed(2)),
      changePercent: Number(((diff / first.close) * 100).toFixed(2)),
      highest: { date: highest.date, price: Number(highest.high.toFixed(2)) },
      lowest: { date: lowest.date, price: Number(lowest.low.toFixed(2)) },
    },
    data, // ใช้วาดกราฟได้เลย
  };
}

/* ------------------------------------------------------------------
 * 2.2) ดูราคาย้อนหลัง "แต่ละปี" ทุกปีในครั้งเดียว
 *    - getEachYear(2015, 2026) -> สรุปทุกปีตั้งแต่ 2015 ถึง 2026
 *    - ดึงข้อมูลครั้งเดียวแล้วแบ่งตามปี (เร็วกว่าเรียกทีละปี)
 *    - คืนเป็น array เรียงตามปี แต่ละปีมี summary + data สำหรับวาดกราฟ
 * ------------------------------------------------------------------ */
export async function getEachYear(
  fromYear = new Date().getFullYear() - 9, // ค่าเริ่มต้น: ย้อนหลัง 10 ปี
  toYear = new Date().getFullYear(),
  symbol = SYMBOL,
  interval = "1d"
) {
  const all = await getHistoricalPrices(symbol, {
    from: new Date(Date.UTC(fromYear, 0, 1)),
    to: new Date(Date.UTC(toYear, 11, 31, 23, 59, 59)),
    interval,
  });

  // จัดกลุ่มตามปี
  const byYear = new Map();
  for (const row of all) {
    const y = row.date.getUTCFullYear();
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y).push(row);
  }

  const results = [];
  let prevClose = null; // ราคาปิดสิ้นปีก่อนหน้า ใช้คิด % เปลี่ยนแปลงรายปีให้ต่อเนื่อง

  for (const year of [...byYear.keys()].sort((a, b) => a - b)) {
    const rows = byYear.get(year);
    const first = rows[0];
    const last = rows[rows.length - 1];
    const highest = rows.reduce((a, b) => (b.high > a.high ? b : a));
    const lowest = rows.reduce((a, b) => (b.low < a.low ? b : a));

    // ถ้ามีปีก่อนหน้า ใช้ราคาปิดสิ้นปีก่อนเป็นฐาน ไม่งั้นใช้ราคาปิดวันแรกของปี
    const base = prevClose ?? first.close;
    const diff = last.close - base;

    results.push({
      year,
      summary: {
        startPrice: Number(first.close.toFixed(2)),
        endPrice: Number(last.close.toFixed(2)),
        change: Number(diff.toFixed(2)),
        changePercent: Number(((diff / base) * 100).toFixed(2)),
        highest: { date: highest.date, price: Number(highest.high.toFixed(2)) },
        lowest: { date: lowest.date, price: Number(lowest.low.toFixed(2)) },
        tradingDays: rows.length,
      },
      data: rows,
    });

    prevClose = last.close;
  }

  return results;
}

/* ------------------------------------------------------------------
 * ตัวช่วย: หาราคาปิดของ "วันทำการแรกที่ตรงหรือหลังวันที่ระบุ"
 * (เผื่อวันที่เลือกตรงกับเสาร์-อาทิตย์หรือวันหยุดตลาด)
 * ------------------------------------------------------------------ */
async function getCloseOnOrAfter(symbol, dateStr) {
  const start = new Date(dateStr);
  const end = new Date(start.getTime() + 10 * 24 * 60 * 60 * 1000); // ดูไปข้างหน้า 10 วัน

  const rows = await getHistoricalPrices(symbol, { from: start, to: end });
  if (rows.length === 0) {
    throw new Error(`ไม่พบข้อมูลราคาของ ${symbol} ช่วงวันที่ ${dateStr}`);
  }
  return rows[0]; // { date, close, ... }
}

/* ------------------------------------------------------------------
 * 3) เปรียบเทียบราคาก่อน-หลัง
 *    - ส่งวันที่ 2 วัน  -> เทียบราคาปิดสองวันนั้น
 *    - ส่งวันที่ 1 วัน  -> เทียบราคาวันนั้นกับราคาปัจจุบัน
 * ------------------------------------------------------------------ */
export async function comparePrices(symbol = SYMBOL, dateBefore, dateAfter) {
  const before = await getCloseOnOrAfter(symbol, dateBefore);

  let after;
  if (dateAfter) {
    after = await getCloseOnOrAfter(symbol, dateAfter);
  } else {
    const now = await getCurrentPrice(symbol);
    after = { date: new Date(now.time), close: now.price };
  }

  const diff = after.close - before.close;
  const percent = (diff / before.close) * 100;

  return {
    symbol,
    before: { date: before.date, price: before.close },
    after: { date: after.date, price: after.close },
    diff: Number(diff.toFixed(2)),
    percent: Number(percent.toFixed(2)),
    trend: diff > 0 ? "ขึ้น" : diff < 0 ? "ลง" : "เท่าเดิม",
  };
}

/* ------------------------------------------------------------------
 * ตัวอย่างการใช้งาน
 * ------------------------------------------------------------------ */
async function main() {
  try {
    // ราคาปัจจุบัน
    const current = await getCurrentPrice();
    console.log("ราคาปัจจุบัน:", current);

    // ดูราคาแต่ละปี 10 ปีล่าสุด แสดงเป็นตาราง
    const years = await getEachYear();
    console.table(
      years.map((y) => ({
        ปี: y.year,
        ราคาต้นปี: y.summary.startPrice,
        ราคาปลายปี: y.summary.endPrice,
        "เปลี่ยน %": y.summary.changePercent,
        สูงสุด: y.summary.highest.price,
        ต่ำสุด: y.summary.lowest.price,
        วันทำการ: y.summary.tradingDays,
      }))
    );

    // ราคาย้อนหลังทั้งปี (เปลี่ยนปีได้ตามต้องการ)
    const y2025 = await getYearPrices(2025);
    console.log("สรุปราคาปี 2025:", y2025.summary);
    console.log("จำนวนวันที่มีข้อมูล:", y2025.data.length);

    // เทียบรายปี: 2025 vs 2026
    const y2026 = await getYearPrices(2026);
    console.log("ปี 2025 เปลี่ยน %:", y2025.summary.changePercent);
    console.log("ปี 2026 เปลี่ยน % (ถึงวันนี้):", y2026.summary.changePercent);

    // ราคาย้อนหลัง 1 ปีล่าสุด (ค่าเริ่มต้น)
    const lastYear = await getHistoricalPrices(SYMBOL, { interval: "1d" });
    console.log("1 ปีล่าสุด (5 วันล่าสุด):", lastYear.slice(-5));

    // เปรียบเทียบ 2 วันที่
    const cmp1 = await comparePrices(SYMBOL, "2026-01-02", "2026-06-01");
    console.log("เปรียบเทียบ 2 วันที่:", cmp1);

    // เปรียบเทียบวันที่เลือก กับราคาปัจจุบัน
    const cmp2 = await comparePrices(SYMBOL, "2026-01-02");
    console.log("เปรียบเทียบกับราคาปัจจุบัน:", cmp2);
  } catch (err) {
    console.error("เกิดข้อผิดพลาด:", err.message);
  }
}

// รัน main() เฉพาะตอนสั่ง node amzn-tracker.js โดยตรง (ไม่รันตอนถูก import จาก server.js)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
