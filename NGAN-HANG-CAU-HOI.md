# Quản lý ngân hàng câu hỏi

Mở [Ngân hàng câu hỏi](https://ttk142keith.github.io/on-tap-chung-chi/admin.html#questions) sau khi đăng nhập học viện.

## Quản trị viên

1. Chọn môn nguồn, tìm câu theo ID, nội dung hoặc chủ đề. Mở câu để đọc các lựa chọn và đáp án.
2. Chọn Đề xuất thêm, sửa, ẩn, hiện lại hoặc xóa. Ghi rõ lý do, căn cứ và ngày hiệu lực nếu có. Ngày này chỉ phục vụ tra cứu.
3. Bấm **Gửi Admin duyệt**. Kiểm tra **Đề xuất của tôi** và bấm **Tải lại** để xem kết quả. Đề xuất bị từ chối có ghi lý do. Tạo đề xuất mới nếu cần sửa.
4. Câu được dùng chung có thể ảnh hưởng nhiều kỳ thi. Quản lý quỹ dùng lại một phần nội dung của các môn CCCM và CCHN.

## Admin

- Tại **Duyệt đề xuất**, so sánh bản gốc và bản đề xuất trước khi công bố. Nếu câu gốc đã thay đổi, tải lại và yêu cầu gửi đề xuất mới. Admin không tự duyệt đề xuất mình đã gửi khi còn là quản trị viên.
- Admin có thể thao tác trực tiếp. Tạm dừng dùng câu bằng **Ẩn**. Chọn **Đã ẩn** để hiện lại. **Xóa** gỡ câu khỏi kho hiện tại. Lịch sử luyện tập cũ được giữ theo môn và ID.
- **Excel** cho phép tải mẫu hoặc xuất toàn bộ câu nguồn. Tệp xuất có thể chứa đáp án, chỉ chia sẻ với người có quyền. Dùng một trang tính .xlsx, tối đa 5.000 dòng và 16 MB. Dùng mã môn trong danh sách, điền A và B trở lên theo thứ tự, đáp án là một chữ cái. Ghi ngày theo YYYY-MM-DD dưới dạng văn bản.
- Để trống ID cho câu mới. Khi sửa, giữ ID, mã môn, trạng thái và phiên bản từ tệp xuất gần nhất. Mỗi lần nhập đều có bước kiểm tra và xác nhận. Bỏ dòng không xóa câu. Các câu trùng nội dung trong cùng môn được phát hiện sau khi chuẩn hóa chữ hoa, chữ thường và khoảng trắng.
- **Phiên bản** khôi phục toàn bộ kho thành một phiên bản mới. Lịch sử có thể khôi phục bắt đầu từ bản ngay trước lần công bố đầu tiên sau nâng cấp. Bản ghi nhật ký cũ không đủ để dựng lại kho.
- **Nạp HTML** vẫn dành cho bản đầy đủ, có thể thay thế cả thay đổi trên web. Ưu tiên Excel hoặc sửa từng câu khi chỉ cập nhật một phần. Học viên mở lại trang để nhận bản mới.

## Triển khai

Chỉ Admin được ghi ngân hàng. Firestore lưu các phần đã công bố dưới dạng bất biến. Mỗi lần công bố ghi phần mới, lưu chỉ mục cũ vào bankVersions, thay chỉ mục bankMeta/index và ghi nhật ký trong một giao dịch. Khi duyệt, giao dịch đồng thời cập nhật bankRequests. Người học chỉ đọc các phần hiện hành trong phạm vi được cấp. Ẩn là bộ lọc giao diện học, không dùng để bảo mật nội dung. Các phiên bản lưu lâu dài sẽ tăng dung lượng Firestore.

Khi cập nhật quy tắc, chỉ thay phần ngân hàng, đối chiếu kỹ các mục khác với Firebase đang chạy, đặc biệt phần exams. Không đưa tệp đề, dữ liệu học viên hoặc tài khoản thử lên GitHub.
