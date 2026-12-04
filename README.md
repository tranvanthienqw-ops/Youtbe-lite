# YouTube Lite

Giao diện web xem video gọn nhẹ, React + Vite.

## Chạy local
```bash
npm install
npm run dev
```
Mở địa chỉ được Vite in ra (thường là http://localhost:5173).

## Tính năng hiện tại
- Giao diện responsive, dark mode.
- Tìm kiếm qua các máy chủ Invidious công cộng (cần kết nối internet; máy chủ có thể không ổn định).
- Phát video qua Invidious embed.
- Lưu yêu thích và lịch sử trong localStorage của trình duyệt.

## Giới hạn quan trọng
Đây không phải dịch vụ YouTube Premium và không đảm bảo loại bỏ quảng cáo trên mọi video. Máy chủ Invidious là dịch vụ bên thứ ba, có thể thay đổi hoặc ngừng hoạt động. Trình phát/nguồn video phải tuân thủ điều khoản và chính sách của nhà cung cấp.

## MongoDB Atlas (AI key cloud vault)

The AI key vault uses MongoDB Atlas. Configure these environment variables in the local `.env.local` file and in Vercel Project Settings → Environment Variables:

- `MONGODB_URI`: MongoDB Atlas connection string (keep private; never use a `NEXT_PUBLIC_`/`VITE_` prefix).
- `MONGODB_DB`: database name, for example `youtube_future`.
- `AUTH_JWT_SECRET`: a unique random secret of at least 32 bytes used to sign secure, HttpOnly login cookies.

Create a least-privilege Atlas database user and allow the Vercel deployment to reach the cluster. Atlas serverless deployments may require Network Access configuration appropriate for Vercel's changing egress IPs. Do not commit `.env.local` or share database credentials in chat.

User passwords are hashed with bcrypt. API keys are encrypted in the browser with AES-GCM before the encrypted vault blob is stored in MongoDB. The vault passphrase is never sent to the server. Users authenticate with an HttpOnly, Secure, SameSite=Strict session cookie; vault records are queried by the authenticated account ID.
