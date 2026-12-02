/**
 * Chisato OAuth Role Reward Server
 * รับยศ Discord ผ่านลิงก์ OAuth
 *
 * Env:
 * TOKEN
 * CLIENT_ID
 * CLIENT_SECRET
 * REDIRECT_URI
 * GUILD_ID
 * PORT
 */

const express = require('express');
const app = express();

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;
const REDIRECT_URI = process.env.REDIRECT_URI;
const GUILD_ID = process.env.GUILD_ID || '1576560789823815791';
const ROLE_ID = '1577672555169447936';
const LOG_CHANNEL_ID = '1577673186349416523';
const PORT = process.env.PORT || 3000;

if (!TOKEN || !CLIENT_ID || !CLIENT_SECRET || !REDIRECT_URI) {
  console.error('กรุณาตั้ง TOKEN, CLIENT_ID, CLIENT_SECRET, REDIRECT_URI');
  process.exit(1);
}

// หน้าแรก → Discord OAuth
app.get('/', (req, res) => {
  const state = 'st_' + Date.now() + '_' + GUILD_ID;
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'identify',
    state,
    prompt: 'none'
  });

  res.redirect('https://discord.com/api/oauth2/authorize?' + params.toString());
});

// Callback
app.get('/callback', async (req, res) => {
  const code = req.query.code;

  if (!code) {
    return res.status(400).send(htmlPage('ไม่สำเร็จ', 'ไม่พบรหัสยืนยันจาก Discord ค่ะ', false));
  }

  try {
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: REDIRECT_URI
      })
    });

    const tokenData = await tokenRes.json();

    if (!tokenData.access_token) {
      console.error('Token error:', tokenData);
      return res.status(400).send(htmlPage('ไม่สำเร็จ', 'ยืนยันตัวตนไม่สำเร็จ กรุณาลองใหม่อีกครั้งนะคะ', false));
    }

    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: 'Bearer ' + tokenData.access_token }
    });

    const user = await userRes.json();

    if (!user.id) {
      return res.status(400).send(htmlPage('ไม่สำเร็จ', 'ไม่สามารถดึงข้อมูลผู้ใช้ได้ค่ะ', false));
    }

    // ใส่ยศด้วยบอท
    const roleRes = await fetch(
      `https://discord.com/api/v10/guilds/${GUILD_ID}/members/${user.id}/roles/${ROLE_ID}`,
      {
        method: 'PUT',
        headers: {
          Authorization: 'Bot ' + TOKEN,
          'Content-Type': 'application/json',
          'X-Audit-Log-Reason': 'OAuth Role Reward - Update'
        }
      }
    );

    if (roleRes.status === 204 || roleRes.ok) {
      await sendLog(user);

      return res.send(htmlPage(
        'รับยศสำเร็จ',
        `ยินดีด้วยค่ะ <b>${escapeHtml(user.global_name || user.username)}</b><br>คุณได้รับยศ <b>𐔌✨꒱-𝗨𝗣𝗗𝗔𝗧𝗘</b> เรียบร้อยแล้ว`,
        true
      ));
    }

    const errBody = await roleRes.text();
    console.error('Role add failed:', roleRes.status, errBody);

    if (roleRes.status === 404) {
      return res.status(400).send(htmlPage(
        'ไม่สำเร็จ',
        'ไม่พบคุณในเซิร์ฟเวอร์ค่ะ<br>กรุณาเข้าเซิร์ฟก่อน แล้วค่อยกดลิงก์นี้อีกครั้งนะคะ',
        false
      ));
    }

    return res.status(400).send(htmlPage(
      'ไม่สำเร็จ',
      'ไม่สามารถมอบยศได้ในขณะนี้<br>อาจมียศนี้อยู่แล้ว หรือบอทไม่มีสิทธิ์จัดการยศ',
      false
    ));

  } catch (err) {
    console.error(err);
    return res.status(500).send(htmlPage('เกิดข้อผิดพลาด', 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่นะคะ', false));
  }
});

async function sendLog(user) {
  try {
    const name = user.global_name || user.username;

    const content =
`✨ **รับยศอัปเดตสำเร็จ**

> ผู้ใช้: <@${user.id}>
> ยศ: <@&${ROLE_ID}>
> เวลา: <t:${Math.floor(Date.now() / 1000)}:F>

ยินดีต้อนรับสู่ทีมอัปเดตนะคะ~`;

    await fetch(`https://discord.com/api/v10/channels/${LOG_CHANNEL_ID}/messages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bot ' + TOKEN,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ content })
    });

  } catch (e) {
    console.error('ส่ง log ไม่สำเร็จ:', e.message);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function htmlPage(title, message, success) {
  const color = success ? '#A8E6CF' : '#FFAAA5';
  const emoji = success ? '✨' : '💔';

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} • Chisato</title>
</head>
<body>
  <div class="card">
    <div class="emoji">${emoji}</div>
    <h1>${title}</h1>
    <p>${message}</p>
    <a class="btn" href="https://discord.com/channels/${GUILD_ID}">กลับไป Discord</a>
    <div class="foot">Powered by Chisato</div>
  </div>
</body>
</html>`;
}

app.listen(PORT, () => {
  console.log(`OAuth Role server running on port ${PORT}`);
  console.log(`Authorize URL: http://localhost:${PORT}/`);
});
