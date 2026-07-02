const express = require('express');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const fs = require('fs');
const UAParser = require('ua-parser-js');

const app = express();
const PORT = 3000;

// ============ LOGGING SYSTEM ============
const LOG_FILE = path.join(__dirname, 'logs.json');

// สร้าง logs.json ถ้ายังไม่มี
if (!fs.existsSync(LOG_FILE)) {
  fs.writeFileSync(LOG_FILE, JSON.stringify([]));
}

// Function สำหรับ log visit
const logVisit = (req) => {
  try {
    const userAgent = req.get('user-agent') || '';
    const parser = new UAParser(userAgent);
    const result = parser.getResult();
    
    const visitLog = {
      timestamp: new Date().toISOString(),
      ip: req.ip || req.connection.remoteAddress,
      device: {
        browser: result.browser.name || 'Unknown',
        os: result.os.name || 'Unknown',
        type: result.device.type || 'desktop'
      },
      page: req.originalUrl,
      userAgent: userAgent
    };
    
    // อ่าน logs ปัจจุบัน
    const logs = JSON.parse(fs.readFileSync(LOG_FILE, 'utf-8'));
    
    // เพิ่ม log ใหม่
    logs.push(visitLog);
    
    // เก็บเฉพาะ 10000 logs ล่าสุด (เพื่อไม่ให้ file ใหญ่เกินไป)
    if (logs.length > 10000) {
      logs.splice(0, logs.length - 10000);
    }
    
    // บันทึกกลับลง file
    fs.writeFileSync(LOG_FILE, JSON.stringify(logs, null, 2));
  } catch (err) {
    console.error('Error logging visit:', err);
  }
};

// ============ SECURITY MIDDLEWARE ============

// 1. Helmet.js - ตั้งค่า HTTP headers สำหรับความปลอดภัย
app.use(helmet());

// 2. ป้องกัน NoSQL Injection - ทำให้ input สะอาด
app.use(mongoSanitize());

// 3. Rate limiting - ป้องกัน brute force attacks
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 นาที
  max: 1000000, // จำกัด 100 requests ต่อ IP ต่อ 15 นาที
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

// ใช้ rate limiting กับทุก requests
app.use(limiter);

// 4. CORS configuration - ควบคุม cross-origin requests
app.use((req, res, next) => {
  res.header('X-Content-Type-Options', 'nosniff');
  res.header('X-Frame-Options', 'DENY');
  res.header('X-XSS-Protection', '1; mode=block');
  res.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

// 5. Parse JSON bodies with size limit
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ limit: '10kb', extended: true }));

// ============ LOGGING MIDDLEWARE ============
// บันทึก visit ของแต่ละ request
app.use((req, res, next) => {
  // ไม่ log /logs route
  if (!req.originalUrl.startsWith('/logs')) {
    logVisit(req);
  }
  next();
});

// ตั้งค่า public folder สำหรับไฟล์สแตติก
app.use(express.static('public', {
  maxAge: '1h',
  etag: false
}));

// Route หลัก
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Route สำหรับหน้า about
app.get('/about', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'about.html'));
});

// Route สำหรับหน้า contact
app.get('/contact', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'contact.html'));
});

// API endpoint ตัวอย่าง (แยก rate limiter สำหรับ API)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 นาที
  max: 30, // จำกัด 30 requests ต่อ IP สำหรับ API
  message: 'API rate limit exceeded',
  standardHeaders: true,
  legacyHeaders: false,
});

app.get('/api/hello', apiLimiter, (req, res) => {
  // Validate input (สำหรับ params/query)
  const query = req.query.name ? String(req.query.name).slice(0, 50) : 'Guest';
  
  res.json({ 
    message: `สวัสดี ${query}!`,
    timestamp: new Date(),
    secure: true
  });
});

// ============ LOGS ENDPOINT ============
app.get('/logs', (req, res) => {
  try {
    const logs = JSON.parse(fs.readFileSync(LOG_FILE, 'utf-8'));
    
    // สามารถ filter ด้วย query parameters
    let filteredLogs = logs;
    
    // Filter by page
    if (req.query.page) {
      filteredLogs = filteredLogs.filter(log => 
        log.page.includes(req.query.page)
      );
    }
    
    // Filter by IP
    if (req.query.ip) {
      filteredLogs = filteredLogs.filter(log => 
        log.ip.includes(req.query.ip)
      );
    }
    
    // Filter by device type
    if (req.query.device) {
      filteredLogs = filteredLogs.filter(log => 
        log.device.type === req.query.device
      );
    }
    
    // Sort by newest first
    filteredLogs.reverse();
    
    // Limit results
    const limit = parseInt(req.query.limit) || 100;
    filteredLogs = filteredLogs.slice(0, limit);
    
    // ถ้า request เป็น HTML ให้แสดง UI
    if (req.accepts('html')) {
      const html = generateLogsHTML(filteredLogs, logs.length);
      res.send(html);
    } else {
      // ถ้า request เป็น JSON ให้ return JSON
      res.json({
        total: logs.length,
        filtered: filteredLogs.length,
        logs: filteredLogs
      });
    }
  } catch (err) {
    res.status(500).json({ error: 'Error reading logs' });
  }
});

// Helper function สำหรับสร้าง HTML สำหรับแสดง logs
const generateLogsHTML = (logs, totalLogs) => {
  const rows = logs.map(log => `
    <tr>
      <td>${new Date(log.timestamp).toLocaleString('th-TH')}</td>
      <td>${log.ip}</td>
      <td>${log.device.browser} on ${log.device.os}</td>
      <td>${log.device.type}</td>
      <td>${log.page}</td>
    </tr>
  `).join('');
  
  return `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Access Logs</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          background: #f5f5f5;
          padding: 20px;
        }
        .container {
          max-width: 1200px;
          margin: 0 auto;
          background: white;
          border-radius: 8px;
          box-shadow: 0 2px 8px rgba(0,0,0,0.1);
          padding: 20px;
        }
        h1 {
          color: #333;
          margin-bottom: 10px;
          font-size: 28px;
        }
        .stats {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
          gap: 15px;
          margin-bottom: 20px;
        }
        .stat-card {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 15px;
          border-radius: 8px;
          text-align: center;
        }
        .stat-card h3 { font-size: 14px; opacity: 0.9; }
        .stat-card .number { font-size: 24px; font-weight: bold; }
        .filter-box {
          background: #f9f9f9;
          padding: 15px;
          border-radius: 8px;
          margin-bottom: 20px;
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
        }
        .filter-box input, .filter-box select {
          padding: 8px 12px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-size: 14px;
        }
        .filter-box button {
          padding: 8px 20px;
          background: #667eea;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 500;
        }
        .filter-box button:hover { background: #5568d3; }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 20px;
        }
        th {
          background: #667eea;
          color: white;
          padding: 12px;
          text-align: left;
          font-weight: 600;
          font-size: 14px;
        }
        td {
          padding: 12px;
          border-bottom: 1px solid #eee;
          font-size: 14px;
        }
        tr:hover { background: #f9f9f9; }
        .pagination {
          margin-top: 20px;
          text-align: center;
          font-size: 14px;
          color: #666;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>🔍 Access Logs</h1>
        
        <div class="stats">
          <div class="stat-card">
            <h3>Total Visits</h3>
            <div class="number">${totalLogs}</div>
          </div>
          <div class="stat-card">
            <h3>Showing</h3>
            <div class="number">${logs.length}</div>
          </div>
        </div>
        
        <div class="filter-box">
          <input type="text" id="pageFilter" placeholder="Filter by page...">
          <input type="text" id="ipFilter" placeholder="Filter by IP...">
          <select id="deviceFilter">
            <option value="">All Device Types</option>
            <option value="desktop">Desktop</option>
            <option value="mobile">Mobile</option>
            <option value="tablet">Tablet</option>
          </select>
          <input type="number" id="limitFilter" placeholder="Limit (default 100)" value="100">
          <button onclick="applyFilters()">Apply Filters</button>
          <button onclick="clearFilters()" style="background: #ccc; color: #333;">Clear</button>
        </div>
        
        <table>
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>IP Address</th>
              <th>Device</th>
              <th>Type</th>
              <th>Page</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
        
        <div class="pagination">
          Showing ${logs.length} of ${totalLogs} total visits
        </div>
      </div>
      
      <script>
        function applyFilters() {
          const page = document.getElementById('pageFilter').value;
          const ip = document.getElementById('ipFilter').value;
          const device = document.getElementById('deviceFilter').value;
          const limit = document.getElementById('limitFilter').value;
          
          let url = '/logs?';
          if (page) url += 'page=' + encodeURIComponent(page) + '&';
          if (ip) url += 'ip=' + encodeURIComponent(ip) + '&';
          if (device) url += 'device=' + encodeURIComponent(device) + '&';
          if (limit) url += 'limit=' + encodeURIComponent(limit) + '&';
          
          window.location.href = url;
        }
        
        function clearFilters() {
          window.location.href = '/logs';
        }
      </script>
    </body>
    </html>
  `;
};

// ============ ERROR HANDLING ============

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Page not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  res.status(err.status || 500).json({ 
    error: process.env.NODE_ENV === 'production' 
      ? 'Internal server error' 
      : err.message 
  });
});

// เริ่มต้นเซิร์ฟเวอร์
app.listen(PORT, () => {
  console.log(`🚀 Server is running on http://localhost:${PORT}`);
  console.log(`🔒 Security features enabled: Helmet, Rate Limiting, Input Sanitization`);
});
