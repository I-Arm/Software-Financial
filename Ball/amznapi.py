import requests
import os
API_KEY = os.environ["FINNHUB_KEY"]

url = f"https://finnhub.io/api/v1/quote?symbol=AMZN&token={API_KEY}"
data = requests.get(url).json()

print("ราคาปัจจุบัน:", data["c"])
print("เปลี่ยนแปลง:", data["d"], f"({data['dp']}%)")
print("สูงสุดวันนี้:", data["h"])
print("ต่ำสุดวันนี้:", data["l"])
print("ราคาเปิด:", data["o"])
print("ปิดเมื่อวาน:", data["pc"])

#วิธีใช้ใส่ใน Terminal // setx FINNHUB_KEY "ใส่_API_KEY_ของตัวเอง"