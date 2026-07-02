# Zackky Dev - Web Server

เว็บไซต์ตัวอย่างที่สร้างด้วย **Node.js** และ **Express** พร้อมระบบบันทึกการเข้าชม (Access Logs) และการตั้งค่าด้านความปลอดภัยพื้นฐาน

---

## เริ่มต้น (Quick start)

1. ติดตั้ง dependencies:
```bash
npm install
```

2. เริ่มเซิร์ฟเวอร์ (พัฒนา/ทดสอบ):
```bash
npm start
```

3. เปิดเบราว์เซอร์และไปที่: `http://localhost:3000`

---

## สถานะปัจจุบัน (อัพเดต)

- ไฟล์หลักของโปรเจกต์: `server.js`, `package.json`, `logs.json`, `README.md`
- หน้าเว็บสาธิตที่มีอยู่: `public/index.html`
- มี route `/about` และ `/contact` ถูกกำหนดไว้ใน `server.js` แต่ไฟล์ `about.html` / `contact.html` **ไม่อยู่ใน `public/`** (จะส่ง 404 หากเรียกจริง)
- ระบบบันทึกการเข้าชมเก็บลง `logs.json` และระบบจะเก็บเฉพาะ **10,000 logs ล่าสุด**

---

## โครงสร้างโปรเจกต์ (สำคัญ)

```
zackky.dev/
├── server.js           # เซิร์ฟเวอร์หลัก (routes, logging, security)
├── package.json        # scripts & dependencies
├── logs.json           # Access logs (JSON array)
├── README.md           # ไฟล์นี้
└── public/             # ไฟล์สแตติก
    ├── index.html
    ├── archive.zip
    ├── old.zip
    └── assets/
        ├── css/
        │   ├── aos.css
        │   ├── bootstrap.min.css
        │   └── style.css
        ├── js/
        │   ├── ajax-form.js
        │   ├── aos.js
        │   ├── bootstrap.bundle.min.js
        │   ├── jquery-3.6.4.js
        │   └── main.js
        └── images/ (หลายไฟล์รูปภาพ และไอคอน)
```

---

## Routes ที่ใช้งานได้ตอนนี้

- `GET /` → ส่ง `public/index.html`
- `GET /api/hello` → ตัวอย่าง API, รองรับ `?name=` (เช่น `/api/hello?name=Zack`)
- `GET /logs` → แสดง Access Logs (คืน HTML หรือ JSON ตาม Accept header)

หมายเหตุ: `/about` และ `/contact` ถูกกำหนดในโค้ด แต่ไม่มีไฟล์ HTML ใน `public/` จึงจะได้ 404 หากเรียกใช้งานจริง

---

## ระบบบันทึกการเข้าชม (Access Logs)

- เก็บข้อมูล: timestamp, IP, device (browser/os/type), page, userAgent
- ไฟล์เก็บอยู่ที่: `logs.json`
- ระบบจะเก็บ **10,000 logs ล่าสุด** เพื่อจำกัดขนาดไฟล์
- `/logs` route จะไม่ถูกรวมในบันทึก เพื่อให้ผลลัพธ์สะอาด

---

## การตั้งค่าด้านความปลอดภัยที่สำคัญ

- ใช้ **helmet** เพื่อเพิ่ม HTTP security headers
- ใช้ **express-mongo-sanitize** เพื่อป้องกัน NoSQL injection
- มี rate limiting:
  - Global limiter (ค่าปัจจุบันในโค้ด: 1,000,000 requests ต่อ 15 นาที — ซึ่งเป็นค่าสูงมากและแทบไม่จำกัด)
  - API limiter: 30 requests ต่อ 15 นาที (สำหรับ `/api/hello`)
- จำกัดขนาด request body: 10KB
- ตั้งค่า headers เพิ่มเติม: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security` เป็นต้น

---

## Dependencies (จาก `package.json`)

- express
- helmet
- express-rate-limit
- express-mongo-sanitize
- ua-parser-js

---

## การใช้งานตัวอย่าง (Examples)

- เรียก API ตัวอย่าง:
```bash
curl http://localhost:3000/api/hello
curl http://localhost:3000/api/hello?name=Thailand
```

- ดูหน้า logs (HTML):
  - เปิด `http://localhost:3000/logs` ในเบราว์เซอร์
- ดู logs ในรูปแบบ JSON:
  - `GET /logs?limit=50` หรือ `GET /logs?page=about&device=mobile`

---

## หมายเหตุเพิ่มเติม

- ถ้าต้องการเพิ่มหน้าตัวอย่าง (about/contact) ให้วางไฟล์ `about.html` และ `contact.html` ลงในโฟลเดอร์ `public/` เพื่อให้ route ที่มีอยู่ใช้งานได้
- ปรับการตั้งค่า rate limiter ใน `server.js` หากต้องการจำกัดการเข้าถึงจริงจัง

---
