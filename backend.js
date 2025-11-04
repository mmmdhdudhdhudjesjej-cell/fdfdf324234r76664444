// api/index.js - Disha_fit API Server (Vercel Serverless Function)

const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
require('dotenv').config();

const app = express();

// زيادة حد البيانات المرسلة (للصور بـ Base64)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(cors());

// اتصال قاعدة البيانات من ملف .env
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

// متغير لحفظ كلمة المرور من ملف .env أو الافتراضية
let adminPassword = process.env.ADMIN_PASSWORD || 'Disha_2025';

// حمّل كلمة المرور من قاعدة البيانات
async function loadAdminPassword() {
  try {
    const result = await pool.query(
      "SELECT value FROM admin_settings WHERE key = 'admin_password'"
    );
    if (result.rows.length > 0) {
      adminPassword = result.rows[0].value;
      console.log('✅ تم تحميل كلمة المرور من قاعدة البيانات');
    }
  } catch (error) {
    console.log('ملاحظة: كلمة المرور ستستخدم الافتراضية');
  }
}

// إنشاء الجداول عند البدء
async function initializeDB() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        phone VARCHAR(20) NOT NULL,
        email VARCHAR(255),
        package VARCHAR(255) NOT NULL,
        price DECIMAL(10, 2),
        goal VARCHAR(255),
        weight DECIMAL(5, 2),
        height INT,
        status VARCHAR(50) DEFAULT 'pending',
        image_body LONGTEXT,
        image_payment LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS admin_settings (
        id SERIAL PRIMARY KEY,
        key VARCHAR(100) UNIQUE NOT NULL,
        value TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('✅ Database initialized successfully');
    
    // حمّل كلمة المرور من قاعدة البيانات
    await loadAdminPassword();
  } catch (error) {
    console.error('❌ Database initialization error:', error);
  }
}

// تهيئة DB عند التشغيل
initializeDB();

// ========== Endpoints للطلبات ==========

// الحصول على جميع الطلبات
app.get('/api/orders', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM orders ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// الحصول على طلب واحد
app.get('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'SELECT * FROM orders WHERE id = $1',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

// إضافة طلب جديد
app.post('/api/orders', async (req, res) => {
  try {
    const {
      name,
      phone,
      email,
      package: pkg,
      price,
      goal,
      weight,
      height,
      image_body,
      image_payment
    } = req.body;

    // التحقق من البيانات المطلوبة
    if (!name || !phone || !pkg || !price) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const result = await pool.query(
      `INSERT INTO orders (name, phone, email, package, price, goal, weight, height, image_body, image_payment)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [name, phone, email || null, pkg, price, goal || null, weight || null, height || null, image_body || null, image_payment || null]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// تحديث طلب
app.put('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, name, phone, email, package: pkg, price, goal, weight, height } = req.body;

    if (!name || !phone || !pkg || !price) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const result = await pool.query(
      `UPDATE orders 
       SET name = $1, phone = $2, email = $3, package = $4, price = $5, 
           goal = $6, weight = $7, height = $8, status = $9, updated_at = CURRENT_TIMESTAMP
       WHERE id = $10
       RETURNING *`,
      [name, phone, email || null, pkg, price, goal || null, weight || null, height || null, status || 'pending', id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating order:', error);
    res.status(500).json({ error: 'Failed to update order' });
  }
});

// حذف طلب
app.delete('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      'DELETE FROM orders WHERE id = $1 RETURNING *',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json({ message: 'Order deleted successfully', order: result.rows[0] });
  } catch (error) {
    console.error('Error deleting order:', error);
    res.status(500).json({ error: 'Failed to delete order' });
  }
});

// تحديث حالة الطلب فقط
app.patch('/api/orders/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    const result = await pool.query(
      `UPDATE orders 
       SET status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// الإحصائيات
app.get('/api/stats', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        COUNT(*)::int as total,
        COUNT(CASE WHEN status = 'pending' THEN 1 END)::int as pending,
        COUNT(CASE WHEN status = 'processing' THEN 1 END)::int as processing,
        COUNT(CASE WHEN status = 'completed' THEN 1 END)::int as completed,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END)::int as cancelled,
        COALESCE(SUM(CASE WHEN status = 'processing' THEN price ELSE 0 END), 0) as revenue
      FROM orders
    `);
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// ========== API لإدارة كلمة المرور ==========

// التحقق من كلمة المرور
app.post('/api/auth/verify', async (req, res) => {
  try {
    const { password } = req.body;
    
    if (!password) {
      return res.status(400).json({ error: 'Password required' });
    }

    if (password === adminPassword) {
      res.json({ valid: true, message: 'Password is correct' });
    } else {
      res.status(401).json({ valid: false, message: 'Invalid password' });
    }
  } catch (error) {
    console.error('Error verifying password:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// تغيير كلمة المرور
app.post('/api/auth/change-password', async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Both passwords required' });
    }

    if (currentPassword !== adminPassword) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    // حدّث في الذاكرة
    adminPassword = newPassword;

    // حفظ في قاعدة البيانات
    try {
      await pool.query(
        `INSERT INTO admin_settings (key, value) VALUES ('admin_password', $1)
         ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = CURRENT_TIMESTAMP`,
        [newPassword]
      );
      console.log('✅ كلمة المرور تم تحديثها وحفظها في قاعدة البيانات');
      res.json({ success: true, message: 'Password changed successfully' });
    } catch (dbError) {
      console.error('❌ خطأ في حفظ كلمة المرور:', dbError);
      return res.status(500).json({ error: 'Failed to save password to database' });
    }
  } catch (error) {
    console.error('Error changing password:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// ========== Health Check ==========

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', message: 'Server is running' });
  } catch (error) {
    res.status(500).json({ status: 'ERROR', message: 'Database connection failed' });
  }
});

// ========== Export للـ Vercel Serverless Function ==========

module.exports = app;