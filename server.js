const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { TikTokLiveConnection } = require('tiktok-live-connector');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.get('/', (req, res) => {
  res.send('Server Cau Nai Ha Live dang hoat dong!');
});

function extractUserInfo(data) {
  const u = (data && data.user) ? data.user : (data || {});
  const avatar =
    u.profilePictureUrl ||
    (u.avatarThumb && Array.isArray(u.avatarThumb.urlList) ? u.avatarThumb.urlList[0] : '') ||
    data.profilePictureUrl ||
    '';
  return {
    userId: u.userId || u.uniqueId || data.uniqueId || '',
    name: u.nickname || u.uniqueId || data.nickname || data.uniqueId || 'Khán giả',
    avatar
  };
}

wss.on('connection', (ws) => {
  let tiktokConnection = null;

  const safeSend = (obj) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  };

  ws.on('message', (message) => {
    try {
      const cmd = JSON.parse(message);
      if (cmd.action === 'connect' && cmd.username) {
        const cleanUsername = String(cmd.username).replace('@', '').trim();
        console.log('Dang ket noi phong Live:', cleanUsername);

        if (tiktokConnection) {
          try { tiktokConnection.disconnect(); } catch (e) {}
        }

        const options = {
          processInitialData: true,
          enableExtendedGiftInfo: true
        };
        if (process.env.SIGN_API_KEY) {
          options.signApiKey = process.env.SIGN_API_KEY.trim();
        }

        tiktokConnection = new TikTokLiveConnection(cleanUsername, options);

        tiktokConnection.on('error', (err) => {
          console.error('Loi TikTok Live:', err && err.message ? err.message : err);
        });

        tiktokConnection.connect().then((state) => {
          console.log('Da vao phong Live:', cleanUsername, state.roomId);
          safeSend({
            type: 'status',
            connected: true,
            roomId: state.roomId,
            username: cleanUsername
          });
        }).catch((err) => {
          const msg = (err && err.message) ? err.message : String(err || 'Khong tim thay phong Live');
          console.error('Ket noi that bai:', msg);
          safeSend({
            type: 'status',
            connected: false,
            error: msg
          });
        });

        // 1. Nguoi xem vao phong
        tiktokConnection.on('member', (data) => {
          const info = extractUserInfo(data);
          safeSend({ type: 'member', ...info });
        });

        // 2. Binh luan (vd: "Xa sui")
        tiktokConnection.on('chat', (data) => {
          const info = extractUserInfo(data);
          safeSend({
            type: 'chat',
            ...info,
            comment: data.comment || ''
          });
        });

        // 3. Tang qua
        tiktokConnection.on('gift', (data) => {
          if (data.giftType === 1 && !data.repeatEnd) return;
          const info = extractUserInfo(data);
          const giftObj = data.gift || {};
          safeSend({
            type: 'gift',
            ...info,
            giftName: data.giftName || giftObj.name || 'Qua tang',
            diamondCount: data.diamondCount || giftObj.diamond_count || 1,
            repeatCount: data.repeatCount || 1
          });
        });

        tiktokConnection.on('streamEnd', () => {
          safeSend({ type: 'status', connected: false, error: 'Phien Live da ket thuc.' });
        });
      }
    } catch (e) {
      console.error('Loi xu ly goi tin:', e);
    }
  });

  ws.on('close', () => {
    if (tiktokConnection) {
      try { tiktokConnection.disconnect(); } catch (e) {}
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server chay tai cong ${PORT}`);
});
