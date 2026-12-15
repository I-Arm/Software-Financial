import yfinance as yf
import matplotlib.pyplot as plt

#ดึงข้อมูลหุ้น Amazon
amzn = yf.Ticker("AMZN")
df = amzn.history(period="1y")

#แสดงข้อมูล 5 แถวล่าสุด
print(df.tail())

#คำนวณหาค่าเฉลี่ย
df["MA20"] = df["Close"].rolling(20).mean()
df["MA50"] = df["Close"].rolling(50).mean()

#บันทึกไฟล์เป็น CSV
df.to_csv("AMZN.csv")

#วาดกราฟ
plt.figure(figsize=(12, 6))
plt.plot(df.index, df["Close"], label="Close")
plt.plot(df.index, df["MA20"], label="MA20")
plt.plot(df.index, df["MA50"], label="MA50")
plt.title("AMZN Stock Price")
plt.xlabel("Date")
plt.ylabel("Price (USD)")
plt.legend()
plt.grid(True)
plt.show()