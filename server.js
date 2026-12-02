const express = require('express');
const http = require('http');
const WebSocket = require('ws');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.get('/', (req, res) => {
  res.send('Server Cau Nai Ha (TikFinity Webhook) dang hoat dong!');
});

function broadcast(payload) {
  const msg = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  });
}

// Nhan su kien tu dong tu TikFinity Webhook
app.all('/webhook', (req, res) => {
  try {
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const query = req.query || {};
    const d = (body.data && typeof body.data === 'object') ? body.data : body;

    const rawEvent = String(body.event || d.event || query.event || '').toLowerCase();
    const userId = String(d.userId || d.uniqueId || query.userId || query.uniqueId || Date.now());
    const name = d.nickname || d.uniqueId || query.nickname || query.uniqueId || 'Khán giả';
    const avatar = d.profilePictureUrl || d.avatar || query.profilePictureUrl || query.avatar || '';
    const comment = d.comment || query.comment || '';
    const giftName = d.giftName || query.giftName || '';
    const diamondCount = Number(d.diamondCount || query.diamondCount || 1);
    const repeatCount = Number(d.repeatCount || query.repeatCount || 1);

    let type = 'member';
    if (rawEvent.includes('chat') || rawEvent.includes('comment') || comment) {
      type = 'chat';
    } else if (rawEvent.includes('gift') || giftName) {
      type = 'gift';
    }

    if (type === 'chat') {
      broadcast({ type: 'chat', userId, name, avatar, comment });
    } else if (type === 'gift') {
      broadcast({ type: 'gift', userId, name, avatar, giftName: giftName || 'Quà tặng', diamondCount, repeatCount });
    } else {
      broadcast({ type: 'member', userId, name, avatar });
    }

    console.log(`[TikFinity -> Game] ${type}: ${name}`);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Loi Webhook:', err);
    res.status(200).json({ ok: false });
  }
});

// Ket noi voi giao dien game Cau Nai Ha
wss.on('connection', (ws) => {
  ws.on('message', (message) => {
    try {
      const cmd = JSON.parse(message);
      if (cmd.action === 'connect') {
        const cleanUsername = String(cmd.username || 'ycho55').replace('@', '').trim();
        ws.send(JSON.stringify({
          type: 'status',
          connected: true,
          roomId: 'tikfinity-auto',
          username: cleanUsername
        }));
      }
    } catch (e) {}
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server chay tai cong ${PORT}`);
});
