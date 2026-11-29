# 🎣 Nhịp Sóng Cần Câu — Game Câu Cá WebGL 3D & Multiplayer HTML5

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/phi554569-alt/nhip-song-can-cau)

Trò chơi câu cá chạy trực tiếp trên trình duyệt (**0 thư viện ngoài / 0 bước build**), kết hợp **WebGL 1.0 3D thuần** cho cả 8 hồ câu, **vật lý sóng mặt nước 2D double-buffered**, **Góc nhìn 1, 3 & 90°**, **vung vợt chủ động (`F`)**, **Kho đồ kéo-thả RPG (`I`)**, **Quay số chọn ô câu 1–20 (`L`)**, và **Multiplayer WebSocket thuần Node.js (`T`)** để nhiều người cùng vào câu chung 1 hồ!

## 🚀 Cách chạy để người khác cùng vào câu

### 1. Chơi chung qua Wi-Fi / mạng LAN (nhanh nhất, 0 cài đặt thêm)
Chỉ cần có **Node.js 18+**, mở terminal tại thư mục dự án và chạy:

```bash
node server.mjs
```

Terminal sẽ tự động in ra:
- Link trên máy bạn: `http://localhost:3000`
- Link Wi-Fi/LAN để gửi cho bạn bè (điện thoại hoặc máy tính cùng Wi-Fi): ví dụ `http://192.168.1.15:3000`

### 2. Đưa lên Internet miễn phí để bạn bè ở xa cùng vào link (Render / Railway / Fly.io)
Dự án đã có sẵn [package.json](package.json) (`"start": "node server.mjs"`) và lắng nghe biến môi trường `PORT`, kèm endpoint `/api/health`:
1. Đẩy thư mục dự án lên GitHub.
2. Tạo **Web Service** mới trên **Render.com** hoặc **Railway.app**, trỏ vào repo đó:
   - Build Command: *(để trống — 0 dependencies)*
   - Start Command: `npm start`
3. Sau khi deploy xong, gửi đường dẫn `https://<ten-app>.onrender.com` (hoặc bấm nút **`🌐 Phòng` → `📋 Chép link mời`** ngay trong game để mời vào phòng riêng `?room=CAU123`).

### 3. Tính năng chơi nhiều người (Multiplayer)
- **Chia ô câu 1–20 không trùng nhau**: Server giữ bảng ô câu chung của từng hồ — khi bấm **🎰 Quay số chọn ô (`L`)**, server chọn ngẫu nhiên một ô còn trống và hiển thị tên người đang ngồi ở từng ô.
- **Bảo toàn tổng số cá toàn hồ**: Cả phòng chia sẻ chung tổng số cá cố định của hồ; xáo đàn cá hoặc câu được cá đều đồng bộ tức thì cho mọi người.
- **Nhìn thấy nhau câu trực tiếp**: Cần thủ khác cùng hồ hiển thị ngay bên bờ với màu áo riêng, tên + số ô, cần câu uốn cong, phao trên mặt nước, dấu `!` khi cá cắn và bảng chúc mừng khi kéo được cá lớn.
- **Trò chuyện (`T`) & Bảng xếp hạng trực tiếp**: Chat phòng, thông báo cá khủng, xếp hạng theo cá nặng nhất và số lượng cá.
- **Tự động chạy Offline**: Nếu mở bằng static server bình thường không có `server.mjs`, game tự vận hành trơn tru ở chế độ 1 người chơi.

## 🎮 Phím điều khiển nhanh
- **Mũi tên / `WASD`**: Di chuyển nhân vật dọc bờ / bến tàu
- **Chuột / Cảm ứng**: Chỉnh hướng & độ cao cần câu, giữ để nạp lực quăng / thu dây, nhấp khi hiện `!`
- **`C` (hoặc `1` / `3`)**: Đổi **Góc nhìn 1** (nhập vai) ↔ **Góc nhìn 3** (toàn cảnh)
- **`F`**: Chủ động vung vợt xúc cá khi kéo sát bờ
- **`I`**: Kho đồ kéo–thả trang bị nhân vật
- **`L`**: Quay số chọn ô câu (tối đa 20 ô/map)
- **`T`**: Phòng chơi nhiều người, Chat & Bảng xếp hạng
- **`G`** Thả ổ nhử · **`E`** Ăn · **`Q`** Uống · **`B`** Cửa hàng · **`J`** Sổ tay · **`M`** Bản đồ · **`P/Esc`** Tạm dừng
