const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');
const multer = require('multer');
const upload = multer({
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1
  }
});

// 使用fields来处理文本字段和文件
const uploadFields = upload.fields([
  { name: 'username', maxCount: 1 },
  { name: 'password', maxCount: 1 },
  { name: 'nickname', maxCount: 1 },
  { name: 'avatar', maxCount: 1 }
]);

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = 'mimimice_2026_game';

// ------------------------------
// 健康检查
// ------------------------------
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ------------------------------
// 1. 注册
// ------------------------------
app.post('/api/register', uploadFields, async (req, res) => {
  console.log('=== 注册请求开始 ===');
  console.log('收到注册请求');
  console.log('请求体:', req.body);
  console.log('文件:', req.files ? Object.keys(req.files).length : 0);
  console.log('请求头:', req.headers['content-type']);

  try {
    const { username, password, nickname } = req.body;

    // 验证必填字段
    if (!username || !password) {
      console.log('缺少必填字段:', { username: !!username, password: !!password });
      return res.status(400).json({ msg: '用户名和密码不能为空' });
    }

    console.log('检查用户名是否存在...');
    const [exist] = await pool.query(
      'SELECT id FROM users WHERE username = ?',
      [username]
    );
    if (exist.length > 0) {
      console.log('用户名已存在');
      return res.status(400).json({ msg: '用户名已存在' });
    }

    console.log('哈希密码...');
    console.log('密码长度:', password.length);
    const hashedPwd = await bcrypt.hash(password, 10);
    console.log('哈希成功，长度:', hashedPwd.length);

    // 处理头像
    const avatarFile = req.files && req.files.avatar ? req.files.avatar[0] : null;
    console.log('头像文件:', avatarFile ? {
      originalname: avatarFile.originalname,
      mimetype: avatarFile.mimetype,
      size: avatarFile.size
    } : '无');

    let avatar = null;
    if (avatarFile) {
      avatar = `data:${avatarFile.mimetype};base64,${avatarFile.buffer.toString('base64')}`;
      console.log('头像base64长度:', avatar.length);
    }

    console.log('准备插入数据库...');
    console.log('参数:', [username, '***hashed***', nickname || '玩家', avatar ? '有头像' : '无头像']);

    const result = await pool.query(
      'INSERT INTO users (username, password, nickname, avatar) VALUES (?, ?, ?, ?)',
      [username, hashedPwd, nickname || '玩家', avatar]
    );

    console.log('数据库插入结果:', result);
    console.log('注册成功');
    return res.json({ msg: '注册成功' });
  } catch (err) {
    console.error('=== 注册错误详情 ===');
    console.error('错误消息:', err.message);
    console.error('错误堆栈:', err.stack);
    console.error('错误代码:', err.code);
    console.error('错误类型:', err.constructor.name);

    // 检查是否是数据库错误
    if (err.code) {
      console.error('数据库错误代码:', err.code);
      console.error('SQL状态:', err.sqlState);
    }

    return res.status(500).json({
      msg: '服务器错误',
      error: err.message,
      code: err.code
    });
  }
});

// ------------------------------
// 2. 登录
// ------------------------------
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const [rows] = await pool.query(
      'SELECT * FROM users WHERE username = ?',
      [username]
    );

    if (rows.length === 0) {
      return res.status(401).json({ msg: '账号或密码错误' });
    }

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(401).json({ msg: '账号或密码错误' });
    }

    const token = jwt.sign(
      { userId: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        avatar: user.avatar
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ msg: '服务器错误' });
  }
});

// ------------------------------
// 3. 保存游戏成绩
// ------------------------------
app.post('/api/save-record', async (req, res) => {
  try {
    const { token, level, stars, accuracy, totalAttempts, correctMatches, unlockedLevel } = req.body;
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId;

    const [exist] = await pool.query(
      'SELECT id FROM game_records WHERE user_id = ? AND level = ?',
      [userId, level]
    );

    if (exist.length > 0) {
      await pool.query(
        `UPDATE game_records SET
          stars = ?,
          accuracy = ?,
          total_attempts = ?,
          correct_matches = ?,
          unlocked_level = ?
        WHERE user_id = ? AND level = ?`,
        [stars, accuracy, totalAttempts, correctMatches, unlockedLevel, userId, level]
      );
    } else {
      await pool.query(
        `INSERT INTO game_records
          (user_id, level, stars, accuracy, total_attempts, correct_matches, unlocked_level)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [userId, level, stars, accuracy, totalAttempts, correctMatches, unlockedLevel]
      );
    }

    return res.json({ msg: '保存成功' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ msg: '保存失败' });
  }
});

// ------------------------------
// 4. 获取用户进度
// ------------------------------
app.post('/api/get-progress', async (req, res) => {
  try {
    const { token } = req.body;
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId;

    const [records] = await pool.query(
      'SELECT level, stars, unlocked_level FROM game_records WHERE user_id = ?',
      [userId]
    );

    let maxUnlocked = 1;
    const levelStars = {};

    records.forEach(r => {
      levelStars[r.level] = r.stars;
      if (r.unlocked_level > maxUnlocked) maxUnlocked = r.unlocked_level;
    });

    return res.json({
      unlockedLevel: maxUnlocked,
      levelStars
    });
  } catch (err) {
    return res.status(500).json({ msg: '获取失败' });
  }
});

// 启动
app.listen(3000, '0.0.0.0', () => {
  console.log('后端服务已启动：http://0.0.0.0:3000');
});