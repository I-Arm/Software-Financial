# Stock Tracker – Yahoo Finance

โปรแกรมดึงข้อมูลราคาหุ้นจาก **Yahoo Finance** พัฒนาด้วย JavaScript (Node.js) สามารถเรียกดูข้อมูลราคาหุ้นย้อนหลังแบบรายสัปดาห์ พร้อมสรุปข้อมูลราคาและส่งออกข้อมูลเป็นไฟล์ CSV และ JSON

## Features

- ดึงข้อมูลราคาหุ้นจาก Yahoo Finance
- แสดงข้อมูลราคาแบบรายสัปดาห์ (Weekly)
- ดูข้อมูลย้อนหลังตามเดือนและสัปดาห์ที่ต้องการ
- แสดงข้อมูล Open, High, Low และ Close (OHLC)
- คำนวณราคาสูงสุดและต่ำสุด
- แสดงราคาล่าสุดของหุ้น
- Export ข้อมูลเป็นไฟล์ CSV และ JSON
- รองรับการค้นหาหุ้นผ่าน Command Line

## Requirements

- Node.js
- npm
- Internet Connection

## Installation

**1. ติดตั้ง Node.js**

ดาวน์โหลดได้ที่ https://nodejs.org/

**2. เปิด Terminal หรือ Command Prompt**

เข้าไปยังโฟลเดอร์โปรเจกต์

**3. ติดตั้ง Dependencies**

```bash
npm init -y
npm install yahoo-finance2
```

## How to Use

เรียกใช้งานโปรแกรมผ่าน Command Line ด้วยคำสั่ง `node Run.mjs`

### 1. ดูข้อมูลหุ้นล่าสุด

```bash
node Run.mjs AMZN
```

แสดงข้อมูลรายสัปดาห์ย้อนหลัง 8 สัปดาห์ พร้อมราคาล่าสุด

### 2. ดูข้อมูลหุ้นตามเดือน

```bash
node Run.mjs AMZN 2025-03
```

แสดงข้อมูลทุกสัปดาห์ของเดือนมีนาคม 2025

### 3. ดูข้อมูลหุ้นตามเดือนและสัปดาห์

```bash
node Run.mjs AMZN 2025-04 2
```

แสดงข้อมูลหุ้นในสัปดาห์ที่ 2 ของเดือนเมษายน 2025

## Project Structure

```text
Stock-Tracker/
│
├── Run.mjs
│
├── output/
│   ├── AMZN_2025-04_w2_weekly.csv
│   └── AMZN_2025-04_w2_weekly.json
│
├── package.json
│
└── README.md
```

## Output

โปรแกรมจะบันทึกข้อมูลที่ดึงมาได้ไว้ในโฟลเดอร์ `output/`

รองรับไฟล์ 2 รูปแบบ

| Format | Description |
|---|---|
| CSV | สำหรับเปิดดูใน Excel หรือ Spreadsheet |
| JSON | สำหรับนำข้อมูลไปใช้ต่อในโปรแกรมอื่น |

## Notes

- ต้องเชื่อมต่ออินเทอร์เน็ตเพื่อดึงข้อมูลจาก Yahoo Finance
- ใช้ Stock Symbol ที่ถูกต้อง เช่น AMZN, AAPL, MSFT
- การระบุปีให้ใช้ ค.ศ. (Gregorian Calendar)
- การแบ่งสัปดาห์ของแต่ละเดือนอ้างอิงจากวันที่วันจันทร์อยู่ในเดือนนั้น
- ข้อมูลของสัปดาห์ปัจจุบันอาจเปลี่ยนแปลงได้ตามราคาตลาดและข้อมูลที่ได้รับจาก Yahoo Finance

## Developer

**Software-Financial Project**

Developed with JavaScript & Node.js

Data Source: Yahoo Finance
