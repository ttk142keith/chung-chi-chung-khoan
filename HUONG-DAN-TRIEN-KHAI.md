# AllTest Online — Hướng dẫn triển khai phần đăng nhập

Tài liệu cho người quản trị. Đặc tả đầy đủ: `DAC-TA.md`.

## 0. Xem thử ngay, chưa cần Firebase (chế độ demo)

1. Mở PowerShell trong thư mục `Online-login-version` và chạy:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File tools\may-chu-thu.ps1
   ```
2. Mở trình duyệt: `http://localhost:8125/?demo=1`
3. Trang đăng nhập có danh sách tài khoản mẫu, bấm vào một tài khoản để điền sẵn. Mật khẩu chung: `demo1234`.
4. Muốn thử cảnh "admin duyệt → người đăng ký tự vào app": mở **2 tab**, tab 1 đăng ký tài khoản mới, tab 2 đăng nhập `admin@demo.test` rồi vào trang quản trị (`/admin.html`).
   Phiên đăng nhập demo lưu theo từng tab nên hai tab dùng được hai tài khoản khác nhau.

Dữ liệu demo chỉ nằm trong trình duyệt của máy này. Chế độ demo chỉ bật được trên `localhost`, không có trên bản đưa lên mạng.
Ngân hàng câu hỏi demo ban đầu trống: đăng nhập `admin@demo.test` → Trang quản trị → tab **Ngân hàng câu hỏi** → chọn file `index.html` bản cũ để nạp thử (xem mục 2, bước 4). Nút **Đặt lại** của demo xoá cả phần này.

## 1. Tạo project Firebase (GĐ0, làm một lần)

1. Vào <https://console.firebase.google.com> → **Add project** (Thêm dự án).
   - Tên project cũng là địa chỉ web: `<tên>.web.app`. Chọn tên ngắn, ví dụ `on-tap-ttk`.
   - Google Analytics: tuỳ chọn. Nếu bật, app chỉ gửi thống kê ẩn danh và không ghi khi chạy trên localhost (xem DAC-TA mục 1).
2. **Build → Authentication → Get started → Sign-in method**:
   - Bật **Email/Password**: chỉ bật dòng đầu, không bật "Email link".
   - Bật **Google**: chọn email hỗ trợ của project.
   - Tab **Templates**: bấm biểu tượng ngôn ngữ, chọn **Tiếng Việt**. Nên sửa thêm tiêu đề thư "Đặt lại mật khẩu", vì thư này cũng được gửi cho người do admin tạo tài khoản. Ví dụ: "Đặt mật khẩu cho tài khoản AllTest".
   - Tab **Settings → Authorized domains**: `localhost` đã có sẵn. Tên miền `<tên>.web.app` và `<tên>.firebaseapp.com` cũng tự có.
3. **Build → Firestore Database → Create database** (console bản mới: **Databases & Storage → Firestore**):
   - Location: **asia-southeast1 (Singapore)**. Chọn sai thì không đổi lại được.
   - Chọn **Production mode**.
   - Vào tab **Rules**, xoá nội dung cũ, dán toàn bộ file `firestore.rules`, rồi bấm **Publish**.
4. **⚙️ Project settings → General → Your apps → biểu tượng `</>` (Web)**:
   - Đặt tên app (ví dụ "AllTest Online") rồi bấm Register.
   - Chép khối `firebaseConfig` vào file `web/js/firebase-config.js`. Thay các giá trị, giữ nguyên tên trường.
   - Các giá trị này không phải bí mật. Dữ liệu được bảo vệ bằng `firestore.rules`.

## 2. Chạy thử với Firebase thật (vẫn chưa cần Node.js)

1. Chạy máy chủ thử như mục 0, nhưng mở `http://localhost:8125/` (không có `?demo=1`).
   - Phải dùng `localhost`, không dùng `127.0.0.1`: Firebase chỉ cho phép đăng nhập trên `localhost`.
2. **Tạo admin đầu tiên**:
   1. Đăng nhập bằng email admin chính (Google hoặc tự đăng ký email), điền khai báo rồi gửi. Màn hình chuyển sang "Đang chờ duyệt".
   2. Mở Firebase console → **Databases & Storage → Firestore** → thẻ **Data** → collection `users` → mở document có email của bạn. Nếu chưa thấy `users` thì nghĩa là chưa gửi khai báo. Không bấm "Start collection", vì app sẽ tự tạo collection này.
   3. Sửa 2 trường: `role` = `admin`, `status` = `active`.
   4. Quay lại trang app: màn hình tự chuyển vào app. Trên menu tên của bạn có mục **Trang quản trị**.
3. Thử các việc sau, vì chế độ demo không kiểm tra được. Mẹo: có thể dùng một hộp thư Gmail cho nhiều tài khoản thử bằng cách thêm `+...` vào email, ví dụ `ten+hv1@gmail.com`, `ten+hv2@gmail.com`. Thư vẫn về cùng hộp thư, còn Firebase coi đó là các tài khoản khác nhau. Nên dùng cửa sổ ẩn danh cho tài khoản thử để không đăng xuất admin.
   - [ ] Đăng ký bằng email: thư xác minh tới được hộp thư (xem cả Spam). Bấm link trong thư rồi bấm "Tôi đã xác minh" thì sang được màn khai báo.
   - [ ] Đăng nhập Google bằng cửa sổ bật lên.
   - [ ] Quên mật khẩu: nhận được thư và đặt lại được mật khẩu.
   - [ ] Trang quản trị → Tạo tài khoản: người được tạo nhận thư đặt mật khẩu, đặt xong thì đăng nhập vào thẳng app.
   - [ ] Duyệt, từ chối: màn hình phía người dùng tự đổi theo.
   - [ ] Chặn đăng nhập (Sửa → Chặn đăng nhập): người bị chặn bị đăng xuất ngay; đăng nhập lại thì thấy lý do. Bỏ chặn thì vào lại được.
   - [ ] Xoá tài khoản (Sửa → Xoá tài khoản): người đó bị đăng xuất; tài khoản biến mất khỏi danh sách. Sau đó xoá tay bản ghi đăng nhập ở Authentication (xem mục 4).
   - [ ] Tài khoản thường mở `/admin.html` thì thấy "Không có quyền".
   - [ ] Firestore console → **Rules → Rules Playground**: thử đọc `users/<uid người khác>` khi đăng nhập bằng tài khoản thường. Kết quả phải là bị từ chối.
4. **Nạp ngân hàng câu hỏi** (làm một lần, sau đó mỗi khi bản cũ có cập nhật):
   1. Kiểm tra quy tắc Firestore hiện hành trước khi phát hành. Bản ngày 13/12/2026 bổ sung tên hiển thị, công ty và đơn vị công tác. Giữ luồng cũ trong thời gian chuyển phiên bản. Bản trên máy chủ chưa mở quyền cập nhật lại kết quả thi tại `exams` có trong tệp Git. Đối chiếu phần này trước khi triển khai toàn bộ tệp.
   2. Đăng nhập admin → **Trang quản trị** → tab **Ngân hàng câu hỏi**.
   3. Ở ô **File index.html bản cũ**, chọn file `OnTapCCCM-BanDayDu\index.html` (bản đầy đủ trên OneDrive, hiện là bản 18/11).
      File chỉ được đọc trên máy, không bị sửa. Danh sách tài khoản / mật khẩu cũ trong file không được gửi lên.
   4. Xem bảng kiểm tra: phải thấy **ghép lại khớp 100% ✓**, ngày dữ liệu 18/11/2026, CCCM 1.866 câu, CCHN 487 câu, CCHN QLQ 509 câu.
   5. Bấm **⬆ Nạp lên hệ thống** và chờ thanh tiến độ chạy hết (25 phần, khoảng nửa phút). Không đóng trang trong lúc nạp.
   6. Bấm **← Về app**: phần ôn tập hiện ra (chọn kỳ thi → môn → Khái niệm / Luyện đề / Thi thử…).
   - [ ] Đăng nhập tài khoản thường chỉ được mở một kỳ thi (ví dụ CCHN): chỉ thấy kỳ thi đó.
   - Lần sau có bản mới: chọn file mới, trang tự so với bản trên hệ thống và chỉ gửi phần thay đổi. Nếu báo “file cũ hơn bản đang có” thì kiểm tra lại đã chọn đúng file chưa.
5. **Thử đồng bộ tiến độ** (cần luật bảo mật bản 07/12 ở bước 4.1):
   - [ ] Luyện vài câu, nộp một bài thi thử ngắn (5 câu). Màn chọn kỳ thi → mở **⚙️ Dữ liệu & góp ý** → bấm **🔄 Đồng bộ ngay**: dòng trạng thái báo "✓ Đã đồng bộ lúc …".
   - [ ] Firestore → **Data**: có `users/<uid>/progress/<môn>`, `activity/<uid>_<ngày>`, `qstats/<môn>`, `exams/<uid>_<môn>_<số>`.
   - [ ] Đăng nhập cùng tài khoản trên máy / trình duyệt khác: tab **Tiến độ** của môn đó có đủ lịch sử thi và số câu đã luyện.
   - [ ] Ở bản cũ bấm "Xuất tiến độ ra file", ở bản online bấm "Nhập tiến độ từ file": tiến độ hiện ra và lên máy chủ sau khi bấm Đồng bộ ngay.
   - Nếu dòng trạng thái báo "⚠️ … không còn quyền ghi" thì kiểm tra lại đã publish luật bảo mật mới và tài khoản còn hạn.

## 3. Đưa lên mạng (Firebase Hosting, cần Node.js)

1. Cài **Node.js LTS** từ <https://nodejs.org>.
2. Chạy lần lượt:
   ```powershell
   npm install -g firebase-tools
   ```
   ```powershell
   firebase login
   ```
3. File `.firebaserc` đã ghi sẵn Project ID `securities-certificate`. Chỉ sửa nếu dùng project khác.
4. Đưa web và luật bảo mật lên:
   ```powershell
   firebase deploy --only "hosting,firestore:rules"
   ```
5. Sau khi chạy được ở `https://<tên>.web.app`, sửa `authDomain` trong `web/js/firebase-config.js` thành `<tên>.web.app`, rồi deploy lại.
   Việc này giúp đăng nhập Google chạy ổn trên iPhone / Safari.

## 3b. Hoặc đưa lên GitHub Pages (không cần Node.js)

Câu hỏi **không** nằm trên GitHub. Repo chỉ chứa code; người dùng đăng nhập xong thì app tải câu hỏi từ Firestore (nạp ở mục 2, bước 4). Nạp ở `localhost` hay ở trang GitHub đều vào cùng một kho, nạp một lần là cả hai nơi đều có.

**Đang chạy (09/12/2026):** repo `ttk142keith/on-tap-chung-chi` (Public), web tại <https://ttk142keith.github.io/on-tap-chung-chi/>. Thư mục `Online-login-version` trên máy đã nối git với repo này (nhánh `main`): sửa xong thì commit rồi `git push`, web tự cập nhật. Các bước 1–4 dưới đây đã làm; bước 5 (Authorized domains) do admin Firebase tự làm.

1. Trên github.com: **New repository**, đặt tên, ví dụ `on-tap-chung-chi`. Gói GitHub miễn phí chỉ bật Pages cho repo **Public**: ai cũng xem được code, nhưng không xem được câu hỏi hay dữ liệu người dùng, vì những thứ đó nằm trên Firestore và được `firestore.rules` bảo vệ.
2. Trong repo vừa tạo, bấm **uploading an existing file** (hoặc **Add file → Upload files**). Mở thư mục `Online-login-version`, chọn **tất cả** bên trong (`.github`, `tools`, `web` và các file lẻ), kéo thả vào trang, rồi bấm **Commit changes**.
   - Không kéo file `index.html` bản cũ hay bất kỳ bản sao câu hỏi nào vào. Bước kiểm tra tự động sẽ dừng, không đưa lên mạng, nếu trong `web/` có file lớn hơn 1 MB.
   - Upload xong, kiểm tra repo có file `.github/workflows/pages.yml`. Nếu không có: **Add file → Create new file**, gõ tên `.github/workflows/pages.yml`, dán nội dung file đó từ máy, rồi Commit.
3. **Settings → Pages → Build and deployment → Source**: chọn **GitHub Actions**.
   Lần upload đầu, tab **Actions** có thể báo lỗi đỏ vì lúc đó Pages chưa bật. Bật xong thì vào **Actions → Dua web len GitHub Pages → Run workflow** (hoặc mở lần chạy lỗi → **Re-run all jobs**). Chờ dấu ✓ xanh, khoảng 1 phút.
4. Địa chỉ web là `https://<tên-tài-khoản>.github.io/<tên-repo>/`, hiện ở đầu trang **Settings → Pages**.
5. Firebase console → **Authentication → Settings → Authorized domains → Add domain**: nhập `<tên-tài-khoản>.github.io`. Chỉ nhập tên miền, không có `https://` và không có `/<tên-repo>`.
   Thiếu bước này thì đăng nhập báo "Tên miền này chưa được cho phép đăng nhập", và link trong thư xác minh / đặt mật khẩu không đưa về được app.
6. Thử trên địa chỉ mới: đăng nhập admin → thấy phần ôn tập → mở được **Trang quản trị**. Thử thêm một tài khoản thường được duyệt.

Về sau:
- **Sửa code**: upload lại file đã sửa vào đúng thư mục trong repo (hoặc sửa thẳng trên GitHub). Web tự cập nhật sau khoảng 1 phút; trình duyệt có thể giữ bản cũ thêm tối đa 10 phút.
- **Câu hỏi có bản mới**: chỉ nạp lại ở tab Ngân hàng câu hỏi, không phải upload gì lên GitHub.
- **Luật bảo mật**: `firestore.rules` trên GitHub không tự lên Firebase. Sửa xong vẫn dán vào Firestore → Rules → **Publish**.
- Bước sửa `authDomain` ở mục 3.5 chỉ dùng cho Firebase Hosting, không làm với GitHub Pages. App đăng nhập Google bằng cửa sổ bật lên nên vẫn chạy; nếu ai đó trên iPhone không đăng nhập Google được thì dùng email + mật khẩu.

## 4. Ghi chú vận hành

- Người dùng mở link từ **Zalo / Facebook** sẽ không đăng nhập Google được, vì Google chặn trình duyệt nhúng. Trang đăng nhập đã có dòng hướng dẫn "Mở bằng trình duyệt". Cách khác là dùng email + mật khẩu.
- Gói Spark giới hạn số email gửi mỗi ngày (thư xác minh, thư đặt mật khẩu). Khi tạo nhiều tài khoản, chia làm nhiều đợt.
- Admin không tự đổi được vai trò / trạng thái của chính mình, để tránh tự khoá mình. Luật bảo mật cũng chặn việc này. Muốn đổi thì nhờ admin khác, hoặc sửa trực tiếp trên Firestore console.
- Mọi thao tác duyệt / từ chối / chặn / bỏ chặn / xoá / đổi vai trò / tạo tài khoản / nạp ngân hàng câu hỏi đều được ghi vào collection `auditLog`. Màn hình xem nhật ký làm ở GĐ3.
- **Ngân hàng câu hỏi trên máy học viên**: app giữ bản đệm trong trình duyệt nên lần mở sau gần như không tốn lượt đọc. Khi đăng xuất, bản đệm bị xoá (phòng máy dùng chung), lần đăng nhập sau tải lại khoảng 3,4 MB.
- **Thư mục `web/_local/`** (nếu có) không được đưa lên mạng (`firebase.json` và workflow GitHub Pages đều đã loại trừ; khi upload lên GitHub bằng trang web thì đừng kéo thư mục này vào, vì nó vẫn hiện trong repo công khai). Không để file `index.html` bản cũ hay bản sao câu hỏi ở chỗ khác trong `web/`.
- **Chặn hay xoá?** Chặn: giữ hồ sơ, người đó không vào được cho tới khi bỏ chặn (dùng khi vi phạm, nghỉ việc, chia sẻ tài khoản). Xoá: dọn sạch dữ liệu và không khôi phục được (dùng cho tài khoản tạo nhầm, gõ sai email, hoặc khi người dùng yêu cầu xoá dữ liệu).
- **Sau khi xoá**: gói miễn phí không cho app xoá bản ghi đăng nhập. Vào Firebase console → **Authentication** → **Users** → tìm email → **⋮** → **Delete account**. Hộp thông báo sau khi xoá có sẵn nút mở trang này. Nếu không xoá bản ghi này, người đó vẫn đăng nhập được nhưng phải khai báo và chờ duyệt lại.
- **Mỗi lần sửa `firestore.rules`**: mở Firestore → thẻ **Rules**, dán toàn bộ nội dung file mới rồi bấm **Publish**. Nếu đã cài Node thì dùng `firebase deploy --only firestore:rules`.
