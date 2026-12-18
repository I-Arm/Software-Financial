// server.js — เว็บเซิร์ฟเวอร์ + API สำหรับติดตามหุ้น AMZN
// รัน: npm start  แล้วเปิด http://localhost:3000

import express from "express";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  getCurrentPrice,
  getYearPrices,
  getEachYear,
  comparePrices,
} from "./amzn-tracker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const SYMBOL = "AMZN";

// เสิร์ฟหน้าเว็บจากโฟลเดอร์ public
app.use(express.static(path.join(__dirname, "public")));

// ตัวช่วยจัดการ error ของ async route
const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error(err);
    res.status(500).json({ error: err.message });
  });

const VALID_INTERVALS = ["1d", "1wk", "1mo"];
const getInterval = (req) =>
  VALID_INTERVALS.includes(req.query.interval) ? req.query.interval : "1d";

// 1) ราคาปัจจุบัน
app.get("/api/current", wrap(async (req, res) => {
  res.json(await getCurrentPrice(SYMBOL));
}));

// 2) สรุปทุกปี  /api/years?from=2015&to=2026
app.get("/api/years", wrap(async (req, res) => {
  const thisYear = new Date().getFullYear();
  const from = Number(req.query.from) || thisYear - 9;
  const to = Number(req.query.to) || thisYear;
  if (from > to) return res.status(400).json({ error: "ปีเริ่มต้นต้องไม่มากกว่าปีสิ้นสุด" });

  const years = await getEachYear(from, to, SYMBOL, getInterval(req));
  // ส่งเฉพาะ summary (ข้อมูลรายวันดึงแยกตอนเลือกปี จะได้โหลดเร็ว)
  res.json(years.map(({ year, summary }) => ({ year, ...summary })));
}));

// 3) ราคารายวันของปีที่เลือก  /api/year/2025
app.get("/api/year/:year", wrap(async (req, res) => {
  const year = Number(req.params.year);
  if (!Number.isInteger(year) || year < 1997) {
    return res.status(400).json({ error: "ปีไม่ถูกต้อง" });
  }
  res.json(await getYearPrices(year, SYMBOL, getInterval(req)));
}));

// 4) เปรียบเทียบก่อน-หลัง  /api/compare?before=2025-01-02&after=2025-12-31
//    (ไม่ใส่ after = เทียบกับราคาปัจจุบัน)
app.get("/api/compare", wrap(async (req, res) => {
  const { before, after } = req.query;
  if (!before || Number.isNaN(Date.parse(before))) {
    return res.status(400).json({ error: "ต้องระบุวันที่ before (YYYY-MM-DD)" });
  }
  if (after && Number.isNaN(Date.parse(after))) {
    return res.status(400).json({ error: "วันที่ after ไม่ถูกต้อง" });
  }
  res.json(await comparePrices(SYMBOL, before, after || undefined));
}));

app.listen(PORT, () => {
  console.log(`เปิดเว็บที่ http://localhost:${PORT}`);
});
