const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { WebcastPushConnection } = require('tiktok-live-connector');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.get('/', (req, res) => {
    res.send('Server Cầu Nại Hà Live đang hoạt động!');
});

wss.on('connection', (ws) => {
    let tiktokConnection = null;

    ws.on('message', (message) => {
        try {
            const cmd = JSON.parse(message);
            // Khi giao diện game bấm nút "Kết nối" kèm username
            if (cmd.action === 'connect' && cmd.username) {
                const cleanUsername = cmd.username.replace('@', '').trim();
                
                if (tiktokConnection) {
                    tiktokConnection.disconnect();
                }

                tiktokConnection = new WebcastPushConnection(cleanUsername, {
                    processInitialData: true,
                    enableExtendedGiftInfo: true
                });

                tiktokConnection.connect().then(state => {
                    ws.send(JSON.stringify({ type: 'status', connected: true, roomId: state.roomId, username: cleanUsername }));
                }).catch(err => {
                    ws.send(JSON.stringify({ type: 'status', connected: false, error: err.message || 'Không tìm thấy phòng Live (Hãy bật Live trước!)' }));
                });

                // 1. Sự kiện người xem vào phòng
                tiktokConnection.on('member', (data) => {
                    ws.send(JSON.stringify({
                        type: 'member',
                        uniqueId: data.uniqueId,
                        nickname: data.nickname,
                        avatar: data.profilePictureUrl
                    }));
                });

                // 2. Sự kiện bình luận (ví dụ: "Xả sui")
                tiktokConnection.on('chat', (data) => {
                    ws.send(JSON.stringify({
                        type: 'chat',
                        uniqueId: data.uniqueId,
                        nickname: data.nickname,
                        avatar: data.profilePictureUrl,
                        comment: data.comment
                    }));
                });

                // 3. Sự kiện tặng quà
                tiktokConnection.on('gift', (data) => {
                    // Chỉ xử lý khi kết thúc chuỗi combo quà (tránh đếm trùng) hoặc quà tặng lẻ
                    if (data.giftType === 1 && !data.repeatEnd) return;
                    ws.send(JSON.stringify({
                        type: 'gift',
                        uniqueId: data.uniqueId,
                        nickname: data.nickname,
                        avatar: data.profilePictureUrl,
                        giftName: data.giftName,
                        diamondCount: data.diamondCount,
                        repeatCount: data.repeatCount
                    }));
                });

                tiktokConnection.on('streamEnd', () => {
                    ws.send(JSON.stringify({ type: 'status', connected: false, error: 'Phiên Live đã kết thúc.' }));
                });
            }
        } catch (e) {
            console.error('Lỗi gói tin:', e);
        }
    });

    ws.on('close', () => {
        if (tiktokConnection) tiktokConnection.disconnect();
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server chạy tại cổng ${PORT}`);
});
