# Stock Backtest – Yahoo Finance

โปรแกรมทดสอบกลยุทธ์ซื้อขายหุ้นย้อนหลัง (Backtest) ด้วย JavaScript (Node.js) ดึงข้อมูลรายวันสดจาก **Yahoo Finance** แล้วสรุปผลกำไร/ขาดทุน เทียบกับการซื้อถือ (Buy & Hold) พร้อมส่งออกเป็นไฟล์ CSV และ JSON

## Features

- ดึงข้อมูลราคารายวันจาก Yahoo Finance ย้อนหลังกี่ปีก็ได้
- 2 กลยุทธ์: **MA Cross** (เฉลี่ยเคลื่อนที่ตัดกัน) และ **Breakout** (ทะลุสูงสุด / หลุดต่ำสุด)
- ตารางรายการซื้อขายทุกครั้ง (วันซื้อ-ขาย ราคา กำไร/ขาดทุน จำนวนวันที่ถือ)
- สรุปผล: ผลตอบแทนรวม, CAGR, Max Drawdown, Sharpe Ratio, Win rate, Profit factor
- เทียบกับ Buy & Hold
- ตั้งค่าทุนเริ่มต้นและค่าคอมมิชชันได้
- Export ผลเป็น CSV และ JSON
- export ฟังก์ชันให้ไฟล์อื่น import ไปใช้ได้ 

## Requirements

- Node.js เวอร์ชัน 18 ขึ้นไป
- Internet Connection

## Installation

ไม่ต้องติดตั้งอะไรเพิ่ม แตก zip แล้วรันได้เลย:

```bash
node Backtest.mjs AMZN
```

`npm install` เป็นตัวเลือก (ติดตั้ง `yahoo-finance2`) ถ้าไม่ติดตั้ง โปรแกรมจะดึงตรงจาก Yahoo ด้วย `fetch` ของ Node ให้เอง

## How to Use

```bash
node Backtest.mjs <หุ้น> [ma|breakout] [ค่า1] [ค่า2] [ทุน] [คอมมิชชัน%] [จำนวนปี]
```

| ตำแหน่ง | ความหมาย | ค่าเริ่มต้น |
|---|---|---|
| หุ้น | ชื่อหุ้น เช่น `AMZN`, `AAPL`, `MSFT` | `AMZN` |
| กลยุทธ์ | `ma` หรือ `breakout` | `ma` |
| ค่า1 | ma = MA ระยะสั้น / breakout = จำนวนวันทำสูงสุดเพื่อซื้อ | 20 |
| ค่า2 | ma = MA ระยะยาว / breakout = จำนวนวันทำต่ำสุดเพื่อขาย | ma = 50, breakout = 10 |
| ทุน | ทุนเริ่มต้น | 10000 |
| คอมมิชชัน% | ค่าธรรมเนียมต่อการซื้อหรือขายหนึ่งครั้ง | 0 |
| จำนวนปี | ย้อนหลังกี่ปี | 5 |

### 1. Backtest ค่าเริ่มต้น

```bash
node Backtest.mjs AMZN
```

AMZN ย้อนหลัง 5 ปี ด้วย MA20 ตัด MA50

### 2. กำหนดค่าเอง

```bash
node Backtest.mjs AMZN ma 20 50 10000 0.1 10
```

ย้อนหลัง 10 ปี ค่าคอมมิชชัน 0.1% ต่อครั้ง

### 3. กลยุทธ์ Breakout

```bash
node Backtest.mjs AMZN breakout 20 10
```

ซื้อเมื่อราคาปิดสูงกว่าราคาสูงสุดของ 20 วันก่อนหน้า และขายเมื่อราคาปิดต่ำกว่าราคาต่ำสุดของ 10 วันก่อนหน้า

### 4. ถามทีละข้อ

```bash
node Backtest.mjs
```

ถ้ารันจาก Terminal จะถามทีละข้อ ถ้ารันแบบไม่มี Terminal จะใช้ค่าเริ่มต้นทั้งหมดทันที

## กติกาการจำลอง

- เกิดสัญญาณตอนปิดตลาดวันที่ t แล้วซื้อ/ขายที่ **ราคาเปิดวันที่ t+1** (ไม่แอบดูข้อมูลอนาคต)
- ซื้อแบบ Long เท่านั้น ใช้เงินทั้งหมดซื้อหุ้นเป็นจำนวนเต็ม
- ถ้าข้อมูลหมดแล้วยังถืออยู่ จะคิดขายที่ราคาปิดวันสุดท้าย (ระบุหมายเหตุในตารางรายการ)
- ค่า MA คำนวณจากราคาปิดด้วยวิธีเดียวกับ `rolling(n).mean()` ใน `amzn.py`

ไฟล์นี้ export ฟังก์ชัน `backtest()` ไว้แล้ว ตัวอย่างการเพิ่ม API ใน `server.js`:

```js
import { backtest } from "../Backtest/Backtest.mjs";

// /api/backtest?strategy=ma&p1=20&p2=50&years=5
app.get("/api/backtest", wrap(async (req, res) => {
  const { strategy, p1, p2, years } = req.query;
  const { stats, bt } = await backtest(
    SYMBOL,
    { strategy, param1: p1, param2: p2 },
    Number(years) || 5
  );
  res.json({ stats, trades: bt.trades });
}));
```

## Project Structure

```text
Backtest/
│
├── Backtest.mjs
├── package.json
├── README_HOW_TO_USE.md
│
└── output/
    ├── AMZN_ma20_50_backtest.json
    ├── AMZN_ma20_50_backtest_trades.csv
    └── AMZN_ma20_50_backtest_equity.csv
```

## Output

โปรแกรมจะบันทึกผลไว้ในโฟลเดอร์ `output/`

| ไฟล์ | รายละเอียด |
|---|---|
| `*_backtest.json` | สรุปผลทั้งหมดและรายการซื้อขาย สำหรับนำไปใช้ต่อ |
| `*_trades.csv` | รายการซื้อขายทุกครั้ง เปิดดูใน Excel ได้ |
| `*_equity.csv` | มูลค่าพอร์ตรายวัน ใช้วาดกราฟเทียบกับ Buy & Hold |

## Notes

- ต้องเชื่อมต่ออินเทอร์เน็ตทุกครั้งที่รัน เพราะดึงข้อมูลสดจาก Yahoo Finance
- ใช้ Stock Symbol ที่ถูกต้อง เช่น AMZN, AAPL, MSFT
- ถ้าใช้ MA20/MA50 ควรดึงข้อมูลย้อนหลังอย่างน้อย 2-3 ปี เพื่อให้มีรายการซื้อขายมากพอ
- ผลในอดีตไม่ได้รับประกันผลในอนาคต และโปรแกรมยังไม่รวมภาษี ค่าสลิปเพจ หรือเงินปันผล
- การระบุปีและวันที่ใช้ ค.ศ. (Gregorian Calendar)

## Developer

**Software-Financial Project**

Developed with JavaScript & Node.js

Data Source: Yahoo Finance
