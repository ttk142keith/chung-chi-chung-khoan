# Trang học và Quảng trường

## Phase 1 — Trang học truyền thống

Phát hành từ thư mục `web/` của Online-login-version. Giữ nguyên luồng đăng nhập, xác minh và duyệt tài khoản. Học viên đủ điều kiện vào thẳng trang học. Ứng dụng vẫn ưu tiên liên kết bài học hợp lệ, sau đó đến kỳ thi đã chọn gần nhất hoặc màn chọn kỳ thi.

Trong `web/js/practice.js`, giữ `loadPlaza = null`. Mọi vai trò đều dùng giao diện hiện tại. Không có nút, bản xem thử, yêu cầu tạo nhân vật hay kết nối đến Game Investor. Không cần thay đổi Firebase để triển khai Phase 1.

## Phase 2 — Gặp gỡ và trao đổi

Quảng trường là lựa chọn bổ sung. Học viên có thể học, luyện đề, thi thử và xem tiến độ mà không cần vào Quảng trường.

1. Đặt nút **Đi đến Quảng trường** sau danh sách kỳ thi và sau danh sách môn. Không đặt trong màn làm bài.
2. Khi học viên bấm nút, tải không gian gặp gỡ dựa trên thiết kế Game Investor. Dùng phiên đăng nhập đang có. Không chạy lại luồng đăng nhập, tạo nhân vật bắt buộc hay khởi động phần học của Game Investor.
3. **Quay lại trang học** hoặc phím Escape đóng Quảng trường. Giữ nguyên trang học bên dưới, kỳ thi đã chọn và tiến độ. Không lưu Quảng trường làm điểm đến lần sau.
4. Khi rời ứng dụng, đổi tài khoản hoặc mất quyền học, đóng Quảng trường và ngắt kết nối. Nếu tải lỗi, học viên vẫn có thể quay lại học.

### Điểm tích hợp dành cho người phát triển

- `web/js/practice.js` chỉ gắn lối vào sau khi phần học khởi động xong. Khi đã có mô-đun thực tế, thay giá trị `null` bằng hàm tải động, ví dụ `() => import('./plaza/index.js')`. Đây là đường dẫn dự kiến cho Phase 2. Đặt lại `null` để tắt lối vào.
- `web/js/plaza-entry.js` quản lý hai nút, hộp thoại, lỗi tải và vòng đời. Mô-đun mới xuất hàm `mount({ host, uid, signal })`. Hàm dựng giao diện trong `host`, có thể trả về Promise và phải ngừng tác vụ khi `signal` bị hủy, kể cả trong lúc tải. Hủy đăng ký, gỡ trạng thái trực tuyến, dừng âm thanh, bộ đếm và kết xuất 3D khi rời phòng.
- Dùng `uid` để liên kết phiên. Máy chủ phải kiểm tra tài khoản và quyền truy cập. Không chuyển ngân hàng câu hỏi, điểm thi, email hoặc số điện thoại vào thông tin công khai của nhân vật.
- Bản Game Investor hiện thử trò chuyện qua BroadcastChannel giữa các tab cùng trình duyệt. Kết nối trực tuyến hiện chỉ đồng bộ nhân vật và vị trí. Trước khi mở cho học viên, cần hoàn thiện trao đổi giữa các thiết bị, chốt cách hiển thị tên, lưu tin, chặn và báo cáo, rồi kiểm tra quyền với hai tài khoản thật trên hai thiết bị.

### Kiểm tra trước khi phát hành

| Tình huống | Kết quả mong đợi |
| --- | --- |
| Phase 1, đăng nhập hoặc tải lại | Vào học, không xuất hiện nút, không tải tài nguyên Quảng trường |
| Phase 2, chưa bấm nút | Vẫn ở trang học, chưa tham gia phòng |
| Đang luyện đề hoặc thi thử | Không có nút chuyển sang Quảng trường |
| Mở rồi quay lại hoặc bấm Escape | Trở về đúng màn chọn trước đó, không tải lại trang |
| Thoát khi đang tải, mất quyền hoặc đăng xuất | Không mở lại phòng khi yêu cầu cũ hoàn tất |
| Lỗi kết nối cộng đồng | Có đường quay lại, không ảnh hưởng dữ liệu học |
