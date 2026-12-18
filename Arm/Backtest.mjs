// Backtest.mjs
// Backtest กลยุทธ์ซื้อขายหุ้นจากข้อมูลรายวันของ Yahoo Finance (ดึงสดทุกครั้ง)
// บันทึกผลเป็น CSV + JSON ในโฟลเดอร์ output/ เหมือน HighLowTrackerWeek.mjs
// และ export ฟังก์ชันไว้ให้ไฟล์อื่น (เช่น Tle/server.js) import ไปใช้ต่อได้
//
// ไม่ต้อง npm install ก็รันได้: ใช้ yahoo-finance2 ถ้าติดตั้งไว้ ไม่มีก็ดึงตรงจาก Yahoo ด้วย fetch ของ Node 18+
// (ต้องต่ออินเทอร์เน็ต)
//
// วิธีใช้:
//   node Backtest.mjs                                 -> ถามทีละข้อ (ถ้าไม่ใช่ Terminal จะใช้ค่าเริ่มต้นเลย)
//   node Backtest.mjs AMZN                            -> AMZN ย้อนหลัง 5 ปี, MA Cross 20/50, ทุน 10,000
//   node Backtest.mjs AMZN ma 20 50 10000 0.1 10      -> ย้อนหลัง 10 ปี, ค่าคอมมิชชัน 0.1%
//   node Backtest.mjs AMZN breakout 20 10             -> ซื้อเมื่อทะลุสูงสุด 20 วัน ขายเมื่อหลุดต่ำสุด 10 วัน
//
// ลำดับค่า: <หุ้น> [ma|breakout] [ค่า1] [ค่า2] [ทุน] [คอมมิชชัน%] [จำนวนปี]
//   ma        ค่า1 = MA ระยะสั้น (20)       ค่า2 = MA ระยะยาว (50)
//   breakout  ค่า1 = วันทำสูงสุดเพื่อซื้อ (20)  ค่า2 = วันทำต่ำสุดเพื่อขาย (10)
//   จำนวนปี ค่าเริ่มต้น 5
//
// การจำลอง:
//   - เกิดสัญญาณตอนปิดตลาดวันที่ t แล้วเข้าซื้อ/ขายที่ราคาเปิดวันที่ t+1 (ไม่แอบดูอนาคต)
//   - ซื้อแบบ Long เท่านั้น ใช้เงินทั้งหมดซื้อหุ้นเป็นจำนวนเต็ม
//   - ถ้ายังถืออยู่ตอนข้อมูลหมด จะคิดขายที่ราคาปิดวันสุดท้าย

import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline/promises';
import path from 'node:path';

const DAY = 24 * 60 * 60 * 1000;
const fmt = (d) => new Date(d).toISOString().slice(0, 10);
const round2 = (n) => Math.round(n * 100) / 100;

async function fetchWithLibrary(symbol, period1, period2) {
  const { default: YahooFinance } = await import('yahoo-finance2');
  const yahooFinance = new YahooFinance();
  const result = await yahooFinance.chart(symbol, { period1, period2, interval: '1d' });
  return result.quotes.map((q) => ({ date: fmt(q.date), open: q.open, high: q.high, low: q.low, close: q.close, volume: q.volume }));
}

async function fetchDirect(symbol, period1, period2) {
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?period1=${Math.floor(period1 / 1000)}&period2=${Math.floor(period2 / 1000)}&interval=1d&events=history`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Yahoo Finance ตอบกลับ HTTP ${res.status}`);
  const json = await res.json();
  const r = json?.chart?.result?.[0];
  if (!r?.timestamp) throw new Error(json?.chart?.error?.description ?? `ไม่พบข้อมูลของ ${symbol}`);
  const q = r.indicators.quote[0];
  return r.timestamp.map((t, i) => ({
    date: fmt(t * 1000),
    open: q.open[i],
    high: q.high[i],
    low: q.low[i],
    close: q.close[i],
    volume: q.volume[i],
  }));
}

export async function fetchYahoo(symbol, years = 5) {
  const period2 = new Date();
  const period1 = new Date(period2.getTime() - years * 365 * DAY);

  let raw;
  try {
    raw = await fetchWithLibrary(symbol, period1, period2);
  } catch (e1) {
    try {
      raw = await fetchDirect(symbol, period1.getTime(), period2.getTime());
    } catch (e2) {
      throw new Error(`ดึงข้อมูล ${symbol} จาก Yahoo Finance ไม่สำเร็จ (${e2.message}) ตรวจสอบอินเทอร์เน็ตและชื่อหุ้น`);
    }
  }

  const rows = raw.filter((q) => q.open != null && q.high != null && q.low != null && q.close != null);
  if (rows.length === 0) throw new Error(`ไม่พบข้อมูลราคาของ ${symbol}`);
  return rows;
}




function sma(rows, n, i) {
  if (i + 1 < n) return null;
  let s = 0;
  for (let k = i - n + 1; k <= i; k++) s += rows[k].close;
  return s / n; // เหมือน df["Close"].rolling(n).mean() ใน amzn.py
}

function highestHigh(rows, n, i) {
  // สูงสุดของ n วันก่อนหน้า (ไม่รวมวันนี้)
  if (i < n) return null;
  let h = -Infinity;
  for (let k = i - n; k < i; k++) h = Math.max(h, rows[k].high);
  return h;
}

function lowestLow(rows, n, i) {
  if (i < n) return null;
  let l = Infinity;
  for (let k = i - n; k < i; k++) l = Math.min(l, rows[k].low);
  return l;
}

// คืนฟังก์ชันสัญญาณ: true = ควรถือหุ้น, false = ควรอยู่นอกตลาด, null = ข้อมูลยังไม่พอ
function makeSignal(rows, { strategy, param1, param2 }) {
  if (strategy === 'ma') {
    return (i) => {
      const fast = sma(rows, param1, i);
      const slow = sma(rows, param2, i);
      if (fast == null || slow == null) return null;
      return fast > slow;
    };
  }
  // breakout: ซื้อเมื่อปิดทะลุสูงสุด param1 วัน ขายเมื่อปิดหลุดต่ำสุด param2 วัน
  let holding = false;
  return (i) => {
    const hh = highestHigh(rows, param1, i);
    const ll = lowestLow(rows, param2, i);
    if (hh == null || ll == null) return null;
    if (!holding && rows[i].close > hh) holding = true;
    else if (holding && rows[i].close < ll) holding = false;
    return holding;
  };
}

function closeTrade(entry, exitDate, exitPrice, exitFee, stillOpen) {
  const gross = (exitPrice - entry.price) * entry.qty;
  const pnl = gross - entry.fee - exitFee;
  const days = Math.round((new Date(exitDate) - new Date(entry.date)) / DAY);
  return {
    entryDate: entry.date,
    entryPrice: round2(entry.price),
    exitDate,
    exitPrice: round2(exitPrice),
    qty: entry.qty,
    pnl: round2(pnl),
    returnPct: round2((pnl / (entry.price * entry.qty)) * 100),
    holdDays: days,
    note: stillOpen ? 'ยังถืออยู่ (ปิดที่ราคาปิดวันสุดท้าย)' : '',
  };
}

export function runBacktest(rows, cfg) {
  const { initialCapital, feeRate } = cfg;
  const signal = makeSignal(rows, cfg);
  let cash = initialCapital;
  let shares = 0;
  let entry = null;
  let wantHold = false; // สถานะที่สัญญาณต้องการ

  const trades = [];
  const equity = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];

    if (wantHold && shares === 0) {
      const qty = Math.floor(cash / (r.open * (1 + feeRate)));
      if (qty > 0) {
        const cost = qty * r.open;
        const fee = cost * feeRate;
        cash -= cost + fee;
        shares = qty;
        entry = { date: r.date, price: r.open, qty, fee };
      }
    } else if (!wantHold && shares > 0) {
      const proceeds = shares * r.open;
      const fee = proceeds * feeRate;
      cash += proceeds - fee;
      trades.push(closeTrade(entry, r.date, r.open, fee, false));
      shares = 0;
      entry = null;
    }

    equity.push({ date: r.date, equity: cash + shares * r.close });

    const s = signal(i);
    if (s != null) wantHold = s;
  }

  if (shares > 0) {
    const last = rows[rows.length - 1];
    const proceeds = shares * last.close;
    const fee = proceeds * feeRate;
    cash += proceeds - fee;
    trades.push(closeTrade(entry, last.date, last.close, fee, true));
    equity[equity.length - 1].equity = cash;
  }

  return { trades, equity, finalEquity: cash };
}





function maxDrawdown(equity) {
  let peak = -Infinity;
  let worst = 0;
  let worstDate = null;
  for (const e of equity) {
    peak = Math.max(peak, e.equity);
    const dd = e.equity / peak - 1;
    if (dd < worst) {
      worst = dd;
      worstDate = e.date;
    }
  }
  return { value: worst, date: worstDate };
}

function sharpe(equity) {
  const rets = [];
  for (let i = 1; i < equity.length; i++) rets.push(equity[i].equity / equity[i - 1].equity - 1);
  if (rets.length < 2) return null;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1));
  return sd === 0 ? null : (mean / sd) * Math.sqrt(252); // ไม่คิดอัตราดอกเบี้ยปลอดความเสี่ยง
}

export function buildStats(rows, bt, cfg) {
  const { initialCapital, feeRate } = cfg;
  const years = (new Date(rows.at(-1).date) - new Date(rows[0].date)) / (365.25 * DAY);
  const totalReturn = bt.finalEquity / initialCapital - 1;
  const cagr = years > 0 ? (bt.finalEquity / initialCapital) ** (1 / years) - 1 : null;

  const wins = bt.trades.filter((t) => t.pnl > 0);
  const losses = bt.trades.filter((t) => t.pnl <= 0);
  const grossWin = wins.reduce((a, t) => a + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((a, t) => a + t.pnl, 0));

  const bhQty = Math.floor(initialCapital / (rows[0].open * (1 + feeRate)));
  const bhCash = initialCapital - bhQty * rows[0].open * (1 + feeRate);
  const bhFinal = bhCash + bhQty * rows.at(-1).close * (1 - feeRate);
  const bhEquity = rows.map((r) => ({ date: r.date, equity: bhCash + bhQty * r.close }));

  const dd = maxDrawdown(bt.equity);
  const bhDd = maxDrawdown(bhEquity);
  const sh = sharpe(bt.equity);

  return {
    period: { start: rows[0].date, end: rows.at(-1).date, tradingDays: rows.length },
    initialCapital,
    finalEquity: round2(bt.finalEquity),
    totalReturnPct: round2(totalReturn * 100),
    cagrPct: cagr == null ? null : round2(cagr * 100),
    maxDrawdownPct: round2(dd.value * 100),
    maxDrawdownDate: dd.date,
    sharpe: sh == null ? null : round2(sh),
    trades: bt.trades.length,
    winRatePct: bt.trades.length ? round2((wins.length / bt.trades.length) * 100) : null,
    avgTradeReturnPct: bt.trades.length
      ? round2(bt.trades.reduce((a, t) => a + t.returnPct, 0) / bt.trades.length)
      : null,
    profitFactor: grossLoss > 0 ? round2(grossWin / grossLoss) : null,
    buyAndHold: {
      finalEquity: round2(bhFinal),
      totalReturnPct: round2((bhFinal / initialCapital - 1) * 100),
      maxDrawdownPct: round2(bhDd.value * 100),
    },
  };
}





export function makeConfig({ strategy = 'ma', param1, param2, initialCapital = 10000, feePct = 0 } = {}) {
  strategy = String(strategy).toLowerCase();
  if (!['ma', 'breakout'].includes(strategy)) throw new Error('กลยุทธ์ต้องเป็น ma หรือ breakout');

  const defaults = strategy === 'ma' ? [20, 50] : [20, 10];
  const cfg = {
    strategy,
    param1: param1 ? Number(param1) : defaults[0],
    param2: param2 ? Number(param2) : defaults[1],
    initialCapital: Number(initialCapital),
    feeRate: Number(feePct) / 100,
  };

  if (![cfg.param1, cfg.param2, cfg.initialCapital, cfg.feeRate].every((v) => Number.isFinite(v) && v >= 0)) {
    throw new Error('ค่าที่ใส่ต้องเป็นตัวเลขที่ไม่ติดลบ');
  }
  if (cfg.param1 < 1 || cfg.param2 < 1) throw new Error('จำนวนวันต้องมากกว่า 0');
  if (strategy === 'ma' && cfg.param1 >= cfg.param2) {
    throw new Error('ma: ค่าระยะสั้นต้องน้อยกว่าค่าระยะยาว เช่น 20 50');
  }
  return cfg;
}

export const strategyLabel = ({ strategy, param1, param2 }) =>
  strategy === 'ma'
    ? `MA Cross (MA${param1} ตัด MA${param2})`
    : `Breakout (ซื้อเมื่อทะลุสูงสุด ${param1} วัน / ขายเมื่อหลุดต่ำสุด ${param2} วัน)`;

// รวมขั้นตอนทั้งหมด: ดึงข้อมูล -> backtest -> สถิติ  (สำหรับให้ server.js เรียกใช้)
export async function backtest(symbol = 'AMZN', options = {}, years = 5) {
  const cfg = makeConfig(options);
  symbol = String(symbol).toUpperCase();

  const rows = await fetchYahoo(symbol, years);
  if (rows.length < 2) throw new Error('ข้อมูลไม่พอสำหรับทำ Backtest');

  const bt = runBacktest(rows, cfg);
  const stats = buildStats(rows, bt, cfg);
  return { symbol, source: 'yahoo', cfg, rows, bt, stats };
}






async function main() {
  let [symbolArg, strategy, p1, p2, capital, fee, yearsArg] = process.argv.slice(2);

  // ถ้ารันโดยไม่ใส่อะไรต่อท้าย ให้ถามทีละข้อ
  if (process.argv.length <= 2 && process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    symbolArg = (await rl.question('ชื่อหุ้น (กด Enter = AMZN): ')).trim();
    strategy = (await rl.question('กลยุทธ์ ma / breakout (กด Enter = ma): ')).trim();
    p1 = (await rl.question('ค่าที่ 1 (ma=ระยะสั้น, breakout=วันทำสูงสุด) กด Enter = ค่าเริ่มต้น: ')).trim();
    p2 = (await rl.question('ค่าที่ 2 (ma=ระยะยาว, breakout=วันทำต่ำสุด) กด Enter = ค่าเริ่มต้น: ')).trim();
    capital = (await rl.question('ทุนเริ่มต้น (กด Enter = 10000): ')).trim();
    fee = (await rl.question('ค่าคอมมิชชัน % ต่อครั้ง (กด Enter = 0): ')).trim();
    yearsArg = (await rl.question('ย้อนหลังกี่ปี (กด Enter = 5): ')).trim();
    rl.close();
  }

  symbolArg = symbolArg || 'AMZN';
  const years = yearsArg ? Number(yearsArg) : 5;
  if (!Number.isFinite(years) || years <= 0) throw new Error('จำนวนปีต้องเป็นตัวเลขมากกว่า 0');

  console.log(`กำลังดึงข้อมูล ${symbolArg.toUpperCase()} จาก Yahoo Finance ย้อนหลัง ${years} ปี ...`);

  const { symbol, cfg, bt, stats } = await backtest(
    symbolArg,
    { strategy, param1: p1, param2: p2, initialCapital: capital || 10000, feePct: fee || 0 },
    years
  );
  const stratText = strategyLabel(cfg);

  console.log(`กำลัง Backtest ${symbol} ด้วยกลยุทธ์ ${stratText}`);
  console.log(`ข้อมูล ${stats.period.tradingDays} วัน : ${stats.period.start} ถึง ${stats.period.end}`);


  console.log(`\n=== ${symbol} : ${stratText} ===`);
  if (bt.trades.length) {
    console.table(
      bt.trades.map((t, i) => ({
        '#': i + 1,
        วันซื้อ: t.entryDate,
        ราคาซื้อ: t.entryPrice.toFixed(2),
        วันขาย: t.exitDate,
        ราคาขาย: t.exitPrice.toFixed(2),
        จำนวน: t.qty,
        'กำไร/ขาดทุน': t.pnl.toFixed(2),
        'ผลตอบแทน%': t.returnPct.toFixed(2),
        ถือ_วัน: t.holdDays,
      }))
    );
  } else {
    console.log('ไม่มีรายการซื้อขายในช่วงข้อมูลนี้ (ลองปรับค่า parameter หรือใช้ข้อมูลที่ยาวขึ้น)');
  }

  console.log('--- สรุปผล ---');
  console.log(`ทุนเริ่มต้น        : ${cfg.initialCapital.toFixed(2)}`);
  console.log(`มูลค่าพอร์ตสุดท้าย : ${stats.finalEquity.toFixed(2)}  (${stats.totalReturnPct}%)`);
  console.log(`ผลตอบแทนต่อปี(CAGR): ${stats.cagrPct ?? '-'}%`);
  console.log(`Max Drawdown       : ${stats.maxDrawdownPct}% (ต่ำสุดวันที่ ${stats.maxDrawdownDate ?? '-'})`);
  console.log(`Sharpe Ratio       : ${stats.sharpe ?? '-'}`);
  console.log(`จำนวนรายการ        : ${stats.trades}  Win rate ${stats.winRatePct ?? '-'}%  Profit factor ${stats.profitFactor ?? '-'}`);
  console.log(
    `เทียบ Buy & Hold   : ${stats.buyAndHold.finalEquity.toFixed(2)} (${stats.buyAndHold.totalReturnPct}%, Max DD ${stats.buyAndHold.maxDrawdownPct}%)`
  );

  // ---------- บันทึกไฟล์ ----------
  await mkdir('output', { recursive: true });
  const tag = cfg.strategy === 'ma' ? `ma${cfg.param1}_${cfg.param2}` : `breakout${cfg.param1}_${cfg.param2}`;
  const base = `output/${symbol}_${tag}_backtest`;

  await writeFile(
    `${base}.json`,
    JSON.stringify(
      { symbol, strategy: { name: cfg.strategy, param1: cfg.param1, param2: cfg.param2, feeRatePct: cfg.feeRate * 100 }, stats, trades: bt.trades },
      null,
      2
    )
  );

  const tradeCsv = [
    'entryDate,entryPrice,exitDate,exitPrice,qty,pnl,returnPct,holdDays,note',
    ...bt.trades.map((t) =>
      [t.entryDate, t.entryPrice, t.exitDate, t.exitPrice, t.qty, t.pnl, t.returnPct, t.holdDays, t.note].join(',')
    ),
  ].join('\n');
  await writeFile(`${base}_trades.csv`, tradeCsv);

  const eqCsv = ['date,equity', ...bt.equity.map((e) => `${e.date},${round2(e.equity)}`)].join('\n');
  await writeFile(`${base}_equity.csv`, eqCsv);

  console.log(`\nบันทึกแล้ว: ${base}.json, ${base}_trades.csv และ ${base}_equity.csv`);
  console.log('หมายเหตุ: ผลในอดีตไม่ได้รับประกันผลในอนาคต และยังไม่รวมภาษี/สลิปเพจ');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('เกิดข้อผิดพลาด:', err.message);
    process.exit(1);
  });
}
