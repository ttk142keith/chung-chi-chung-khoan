# AllTest Online — Đặc tả hệ thống có backend (Firebase)

Chốt với user ngày 03/12/2026. Ký hiệu: ✅ user chốt · 🔸 mặc định đề xuất, đổi được · ❓ chưa chốt.

## 1. Quyết định

- ✅ **Firebase, gói Spark** (miễn phí, không gắn thẻ). Khi cần Cloud Functions / Storage / sao lưu tự động thì nâng lên Blaze, không phải viết lại.
- ✅ **Quy mô** dưới 500 tài khoản.
- ✅ **Ba cách vào app**
  1. Đăng nhập Google → khai báo → chờ duyệt.
  2. Tự đăng ký bằng email thật + mật khẩu → khai báo → chờ duyệt.
  3. Admin tạo tài khoản bằng email thật → hoạt động ngay.
- ✅ **Đăng ký từ 13/12/2026** — Email đăng nhập đã xác minh, tên tài khoản hiển thị, công ty và đơn vị công tác. Google không cần mật khẩu riêng. Firebase Authentication quản lý mật khẩu đăng ký trực tiếp. Hồ sơ mới chờ Admin hoặc quản trị viên duyệt. Không hỏi ngày sinh, số điện thoại, người giới thiệu hay lịch thi. Hồ sơ cũ vẫn đọc được.
- ✅ **Ba vai trò**: Admin / Quản trị viên (QTV) / Người dùng — xem mục 2.
- ✅ **Bản cũ** (zip offline, file trên OneDrive, repo GitHub `testcccm`) chạy song song một thời gian rồi gỡ.
- 🔸 Tự đăng ký bằng email: phải bấm link xác minh trong email rồi mới gửi khai báo được.
- 🔸 Admin tạo tài khoản: không đặt mật khẩu tạm; hệ thống gửi email "đặt mật khẩu" để người dùng tự đặt.
- 🔸 Mỗi tài khoản có **hạn sử dụng** và **danh sách kỳ thi được mở** (để trống = không hạn / mở tất cả).
- 🔸 Sau khi nạp dữ liệu lên Firestore, **Firestore là nguồn nội dung duy nhất**. Bản cũ đóng băng ở lần build cuối, có thêm dòng thông báo chỉ sang bản online.
- 🔸 Tiến độ cũ: bản online khác địa chỉ web nên không đọc được localStorage cũ → người dùng bấm "Xuất tiến độ" ở bản cũ rồi "Nhập tiến độ" ở bản online.
- 🔸 Góp ý cũ trong Google Sheet giữ nguyên để tra cứu, không chuyển sang.
- ✅ Project Firebase: `securities-certificate` → địa chỉ web sau khi deploy: `securities-certificate.web.app`.
- ✅ Bật Google Analytics (`G-C2XE81FHRD`): chỉ thống kê ẩn danh (lượt vào, bước của cổng đăng nhập, cách đăng nhập) — không gửi họ tên, email, SĐT; không ghi khi chạy trên localhost. Dòng thông báo Analytics ở chân trang đã bỏ theo yêu cầu (09/12). 🔸 Nên hỏi pháp chế công ty có cần thông báo ở chỗ khác không (Nghị định 13/2023).
- ❓ Email tài khoản admin chính · cài Node.js để triển khai.

## 2. Bảng quyền

| Quyền | Admin | QTV | Người dùng |
|---|:-:|:-:|:-:|
| Học lý thuyết, luyện đề, thi thử (kết quả được ghi lại) | ✓ | ✓ | ✓ |
| Gửi góp ý câu hỏi / đáp án, xem trạng thái góp ý của mình | ✓ | ✓ | ✓ |
| Xem khai báo của người **đang chờ duyệt**; duyệt / từ chối | ✓ | ✓ | |
| Sửa câu hỏi, phương án, đáp án, lời giải, lý thuyết | ✓ | ✓ | |
| Thêm / xoá (mềm) câu hỏi, upload Excel | ✓ | ✓ | |
| Xử lý góp ý (chấp nhận → áp vào câu / từ chối kèm phản hồi) | ✓ | ✓ | |
| Chặn / bỏ chặn đăng nhập, đặt hạn dùng, giới hạn kỳ thi | ✓ | 🔸 không | |
| Xoá tài khoản khỏi hệ thống (không xoá được chính mình) | ✓ | | |
| Nâng / hạ vai trò QTV, sửa tài khoản admin/QTV khác | ✓ | | |
| Thống kê nền tảng, thông tin đăng ký của mọi tài khoản | ✓ | | |
| Nhật ký thao tác, khôi phục bản sửa cũ, xuất toàn bộ dữ liệu | ✓ | | |
| Thông báo chung hiện trên app | ✓ | | |

Admin đầu tiên: đăng nhập một lần cho hệ thống tạo hồ sơ, rồi vào Firestore console tự đặt `role: "admin"`, `status: "active"` (làm 1 lần duy nhất).

## 3. Luồng tài khoản

Trạng thái: `pending` (chờ duyệt) → `active` | `rejected`; `active` ↔ `locked`. "Hết hạn" = `active` nhưng `expiresAt` đã qua.

Màn hình theo thứ tự:
1. **Đăng nhập**: Google / Email + mật khẩu / Đăng ký / Quên mật khẩu.
2. **Xác minh email** (chỉ với tự đăng ký email).
3. **Khai báo**.
4. **Chờ duyệt**: hiện trạng thái; nếu bị từ chối thì hiện lý do, cho sửa khai báo và gửi lại.
5. **App**.

Hết hạn hay chưa duyệt thì vẫn đăng nhập được, nhưng luật bảo mật chặn mọi lần đọc nội dung — không chỉ chặn ở giao diện.

**Chặn đăng nhập** (`status: locked`, 07/12): người bị chặn bị đăng xuất ngay, kể cả đang mở app (hồ sơ được theo dõi trực tiếp). Đăng nhập lại cũng bị đăng xuất, kèm lý do chặn. Hồ sơ và tiến độ vẫn giữ. Luật bảo mật chặn mọi lần đọc, và người bị chặn cũng không tự sửa được hồ sơ. Gói Spark không tắt được tài khoản Firebase Auth bằng code. Muốn chặn cả ở tầng Firebase thì vào console → Authentication → Disable account (không bắt buộc).

**Xoá tài khoản** (admin, 07/12): xoá `users/{uid}`, `users/{uid}/progress/*`, `activity` và `exams` của người đó (dữ liệu con xoá trước, hồ sơ xoá sau cùng). Ghi `auditLog` hành động `delete`. Giữ lại: nhật ký thao tác và góp ý đã gửi. Phải gõ lại email để xác nhận. Người đang mở app bị đăng xuất kèm thông báo. Bản ghi trong **Firebase Authentication** phải xoá tay trên console, vì gói Spark không có Admin SDK. Nếu không xoá bản ghi này, người đó đăng nhập lại được nhưng phải khai báo và chờ duyệt như người mới. 🔸 Khi nâng lên Blaze có thể thêm Cloud Function để nút Xoá / Chặn tác động thẳng lên Firebase Auth.

## 4. Dữ liệu Firestore (vùng `asia-southeast1` — Singapore, không đổi được sau khi tạo)

| Collection | Nội dung | Ai đọc / ghi |
|---|---|---|
| `users/{uid}` | Khai báo, `role`, `status`, `expiresAt`, `programs`, `approvedBy/At`, `rejectReason`, `lastActiveAt`, tóm tắt tiến độ | Chủ tài khoản đọc; tự tạo ở trạng thái `pending`/`user`; chỉ sửa được trường khai báo + tóm tắt. QTV: đọc/duyệt hồ sơ `pending`. Admin: toàn quyền |
| `bank/{chunkId}` | Một phần của ngân hàng câu hỏi: `data` (chuỗi JSON ≤ 700 KB), `set`, `path`, `part/parts`, `programs`, `hash` — xem mục 5 | Tài khoản `active` còn hạn đọc phần thuộc kỳ thi được mở (`programs` trống = phần chung); admin/QTV ghi |
| `bankMeta/index` | Mục lục: phiên bản, ngày dữ liệu (`build`), file nguồn, số câu theo kỳ thi/môn (`view`), danh sách phần + mã băm | Tài khoản `active` đọc; admin/QTV ghi |
| `bankHistory/{id}` | Mỗi lần nạp (`type: 'import'`) / sửa: ai, lúc nào, phiên bản, số phần đổi; sau này thêm câu trước → sau | Admin/QTV ghi (chỉ thêm); admin đọc + khôi phục |
| `users/{uid}/progress/{sid}` | Tiến độ một môn: `data` = chuỗi JSON `{history, stats, overrides, bookmarks, marks, resume, session}` (đúng khoá localStorage của bản cũ); tóm tắt để admin xem nhanh: `exams` (số lượt thi), `best` (% cao nhất), `practiced` (số câu đã làm), `seen`, `correct`; thêm `v`, `sid`, `updatedAt`. `progress/_app`: cài đặt chung (kỳ thi đang học, kiểu xem) | Chủ tài khoản đọc / ghi khi còn hoạt động; admin đọc, xoá |
| `activity/{uid}_{yyyymmdd}` | `{uid, date: 'yyyy-mm-dd', n, c, s: {môn: {n, c}}}` — số câu làm (`n`) / đúng (`c`) trong ngày, theo môn; cộng bằng `increment` | Chủ tài khoản ghi (cộng dồn); admin đọc |
| `exams/{uid}_{môn}_{lúc bắt đầu}` | Mỗi bài thi thử: `{uid, sid, start, date, correct, total, pct, pass, dur (giây), answered, wrong: [mã câu], at}` | Chủ tài khoản tạo / ghi lại bài của mình (gửi lại khi mạng chập chờn không bị trùng); admin đọc |
| `qstats/{sid}` | `{q: {mã câu: {n, w}}}` — số lượt làm / sai từng câu trên toàn hệ thống | Tài khoản active cộng dồn; admin đọc |
| `suggestions/{id}` | Góp ý: câu, đáp án hiện tại / đề xuất, nội dung, trạng thái, phản hồi | Người gửi đọc của mình; admin/QTV xử lý |
| `auditLog/{id}` | Duyệt, khoá, đổi vai trò, sửa / xoá / nạp câu | Admin/QTV ghi (chỉ thêm); admin đọc |
| `config/app` | Thông báo chung, phiên bản tối thiểu | Mọi tài khoản active đọc; admin ghi |

## 5. Nội dung câu hỏi

- **Giữ nguyên cấu trúc** `SUBJECTS` / `META` / `DATA` / `CCHN_DATA` / `CCHNQLQ_DATA` của app hiện tại. App tải các chunk về, dựng lại đúng các biến này, nên mã hiển thị / luyện / thi dùng tiếp được. Khi sửa, ghi về đúng nơi lưu thật theo cách `ovSrc()` đang ánh xạ (gồm cả `cmImport`).
- **Cách chia phần** (`web/js/bank-format.js`, 07/12): `DATA`, `CCHN_DATA`, `CCHNQLQ_DATA` tách theo khoá cấp 1 (mỗi môn / mỗi khối một phần); phần nào > 700 KB thì tách tiếp theo khoá con, mảng quá lớn thì cắt thành `.p0`, `.p1`… Mã phần ví dụ `DATA.coban`, `DATA.phapluat.questions`, `CCHN_DATA.luatQuestions`. Bản 18/11: 25 phần, 3,4 MB, phần lớn nhất 558 KB.
- **Quyền đọc theo kỳ thi** (trường `programs` của mỗi phần):
  - `DATA.<môn>` → `cccm`; thêm `cchnqlq` nếu là môn Quản lý quỹ hoặc có câu được CCHN QLQ lấy qua `cmImport` (bản 18/11: coban, phantich, bctc, quanlyquy).
  - `CCHN_DATA.luat*` → `cchn` + `cchnqlq` (bài Luật QLQ dựng từ bộ CCHN Luật); khối khác của `CCHN_DATA` → `cchn`.
  - `CCHNQLQ_DATA.*` → `cchnqlq`. `SUBJECTS`, `META` → chung.
  - Tài khoản mở nhiều kỳ thi đọc hợp các phần; admin/QTV đọc hết.
- **Tải và đệm**: mở app đọc `bankMeta/index` (1 lượt đọc), so mã băm với bản đệm trong IndexedDB (`cccm_bank_cache`), chỉ tải phần nào đổi. Đăng xuất là xoá bản đệm (máy dùng chung). Admin đổi kỳ thi được mở thì app tự tải lại. Kết quả: `window.CCCM.bank` + sự kiện `cccm:bank-ready`.
- **Sửa một câu**: transaction đọc chunk → sửa → ghi chunk + tăng phiên bản + ghi `bankHistory` + `auditLog`. Xoá là xoá mềm (`deleted: true`), khôi phục được.
- **Upload Excel** (đọc ngay trên trình duyệt):
  - Cột: Kỳ thi, Môn, Câu hỏi, A–F, Đáp án, Giải thích, Chủ đề, Nguồn.
  - Có xem trước, báo lỗi, đánh dấu câu nghi trùng, rồi mới nạp.
- **Nạp từ bản cũ** (trang quản trị → tab **Ngân hàng câu hỏi**, chỉ admin; 07/12): chọn file `index.html` bản cũ → đọc 5 khối dữ liệu ngay trên trình duyệt bằng bộ đọc cú pháp riêng (không chạy mã trong file; không đọc `ACCOUNTS`) → chia phần → kiểm tra ghép lại khớp 100% → so mã băm với bản đang có → xem trước số câu theo kỳ thi/môn (kèm chênh lệch), cảnh báo nếu file cũ hơn bản trên hệ thống → chỉ gửi phần thay đổi. Thứ tự ghi: phần → mục lục + `bankHistory` + `auditLog` (`import-bank`) → xoá phần thừa; lỗi giữa chừng thì app vẫn dùng mục lục cũ. Không cần Node. Dùng lại được trong thời gian chạy song song.

## 6. Tiến độ và thống kê

- **Tiến độ** (`web/js/progress-sync.js`, 07/12): localStorage vẫn là bản làm việc của mã ôn tập (`cccm.<uid>.<môn>_<loại>`). Lớp đồng bộ giữ thêm **bản chung** = nội dung máy chủ ở lần đồng bộ gần nhất (`cccm.<uid>.__base.<môn>`) và gộp 3 bên base / máy này / máy chủ. Nhờ vậy đồng bộ bao nhiêu lần cũng không cộng trùng, và thao tác xoá trên một máy (bỏ đánh dấu, "Xóa tiến độ") cũng xoá trên máy chủ.
  - `stats`: cộng dồn từng câu, từng trường số = máy chủ + (máy này − base).
  - `history`: hợp các lượt thi, bỏ lượt máy này đã xoá, mới nhất trước, tối đa 100.
  - `bookmarks`, `marks`: tập hợp — thêm mục mới, bỏ mục máy này đã xoá.
  - `overrides`: từng câu, máy này đổi thì lấy máy này, không thì lấy máy chủ.
  - `resume`, `session`, cài đặt chung: lấy bản mới nhất.
- **Khi nào đồng bộ**:
  - Mở app: kéo về trước khi phần ôn tập chạy (chờ tối đa 10 giây; quá thì chạy bằng dữ liệu trên máy, lượt kéo vẫn hoàn tất sau).
  - ~5 phút sau thay đổi đầu tiên; nếu chỉ đổi vị trí đang học / cài đặt thì ~10 phút; ~4 giây sau khi nộp bài thi hoặc xoá tiến độ.
  - Khi ẩn tab, trước khi đăng xuất (chờ tối đa 5 giây), hoặc bấm **🔄 Đồng bộ ngay** (mục "Dữ liệu & góp ý").
  - Mỗi lần gửi là 1 transaction. Các tab cùng tài khoản trên một máy lần lượt gửi (Web Locks), không cộng trùng. Lỗi mạng: dữ liệu ở lại máy, tự gửi lại sau 5 phút; bị từ chối quyền (hết hạn / bị chặn) thì dừng, báo trên thẻ.
- **Ghi số liệu thống kê** cùng transaction với tiến độ. Mỗi lần trả lời ở Luyện đề và mỗi bài nộp được đưa vào hàng chờ `cccm.<uid>.__q`, gửi xong mới trừ khỏi hàng chờ:
  - `activity`: theo ngày.
  - `exams`: mỗi bài thi.
  - `qstats`: cộng dồn từng câu.

  Tiến độ nhập từ file hay kéo từ máy khác **không** bị tính là hoạt động trong ngày. "Xóa toàn bộ tiến độ" xoá tiến độ trên mọi máy, nhưng giữ `activity` / `exams` (lịch sử cho admin).
- **Trang thống kê của admin**:
  - Số tài khoản theo trạng thái / vai trò.
  - Số người hoạt động trong 7 / 30 ngày; lượt làm bài theo môn.
  - Danh sách tài khoản kèm khai báo.
  - Chi tiết từng người: môn, số câu, tỉ lệ đúng, lịch sử thi, lần vào gần nhất.
  - Những câu bị sai nhiều nhất.
  - Xuất Excel.

## 7. Hạn mức gói Spark (ước tính)

Hạn mức miễn phí của Firestore: 50.000 lượt đọc, 20.000 lượt ghi mỗi ngày, 1 GB lưu trữ.

| Hoạt động | Ước tính |
|---|---|
| Mở app | ~5–15 lượt đọc (chunk chỉ tải khi có thay đổi) |
| Tải nội dung lần đầu trên một máy / sau khi đăng xuất | tối đa 26 lượt đọc (admin: 25 phần + mục lục; tài khoản chỉ mở CCHN: 11) |
| Một lần nạp ngân hàng câu hỏi | số phần thay đổi + 3 lượt ghi (lần đầu: 28) |
| Mở app: kéo tiến độ | 1 lượt đọc / môn đã học (tối đa ~14) |
| Đồng bộ tiến độ + thống kê | mỗi lần gửi ~2–4 lượt ghi (tiến độ môn đang học, `activity`, `qstats`, thêm 1 nếu có bài thi) + 1–2 lượt đọc; học liên tục 1 giờ ≈ 12 lần gửi ≈ 40 lượt ghi |
| Trang thống kê admin | ~500–1.000 lượt đọc / lần mở |

→ Giới hạn chặt nhất là lượt ghi: khoảng 500 giờ học mỗi ngày (VD 250 người × 2 giờ) mới chạm 20.000. Nếu vượt, giãn nhịp gửi (tăng `PUSH_DELAY` trong `progress-sync.js`) hoặc nâng Blaze; phần vượt tính theo bảng giá Firestore, ở quy mô này rất nhỏ.

## 8. Cấu trúc thư mục

```
Online-login-version/       (thư mục dự án trên OneDrive)
  DAC-TA.md                 (file này)
  HUONG-DAN-TRIEN-KHAI.md   các bước GĐ0, tạo admin đầu tiên, chạy thử, deploy
  firebase.json, .firebaserc, firestore.rules, firestore.indexes.json
  tools/may-chu-thu.ps1     máy chủ thử trên máy (localhost:8125, không cần Node)
  .github/workflows/pages.yml  đưa web/ lên GitHub Pages khi nhánh main đổi (bỏ web/_local, chặn file > 1 MB)
  .gitignore                web/_local/, cài đặt máy riêng
  web/                      (thư mục đưa lên Firebase Hosting hoặc GitHub Pages; không chứa câu hỏi)
    index.html              app học viên (khung, không chứa câu hỏi)
    admin.html              trang quản trị
    css/app.css             giao diện theo design system TTK (TTK-Hoc-Vien.html, 07/12): token --ttk-*, sáng/tối;
                            tên --vds-* của app cũ giữ làm bí danh để phần luyện / thi chuyển sang tự theo giao diện mới
    fonts/                  ttk-academy-serif.woff (Noto Serif, cho tiêu đề) + OFL.txt (giấy phép font)
    js/icons.js             bộ icon SVG của design system (24×24, nét 1,65), ic('tên'), icon theo môn, hình nến đầu trang
    js/firebase-config.js   firebaseConfig của project securities-certificate (đã dán 07/12)
    js/backend.js           chọn backend; mô tả giao diện hàm chung
    js/backend-firebase.js  Auth + Firestore thật
    js/backend-demo.js      giả lập bằng localStorage (chỉ localhost, ?demo=1)
    js/auth-gate.js         cổng đăng nhập → đặt window.__CCCM_AUTH, phát 'cccm:auth-ready'; tải ngân hàng câu hỏi → 'cccm:bank-ready'
    js/admin.js             duyệt / từ chối, danh sách tài khoản, tạo tài khoản, nạp ngân hàng câu hỏi
    js/common.js            hằng số, kiểm tra khai báo, lỗi tiếng Việt, theme
    js/bank-format.js       đọc file bản cũ (không eval), chia / ghép phần, quyền theo kỳ thi, số câu theo môn
    js/bank-loader.js       app tải các phần được phép, đệm IndexedDB theo mã băm
    js/bank-cache.js        kho khoá–giá trị IndexedDB (dùng cho bộ đệm và demo)
    js/practice.js          gắn phần ôn tập vào app khi có 'cccm:bank-ready'; tải lại trang khi vào lại / đổi tài khoản
    js/progress-sync.js     đồng bộ tiến độ theo tài khoản (gộp 3 bên) + hàng chờ thống kê activity / qstats / exams
    js/practice/ontap.js    mã luyện đề / thi thử / lý thuyết / mốc số / công thức / review đề / tiến độ của bản cũ (script thường)
    js/practice/ontap.html  khung HTML của phần ôn tập (bản cũ)
    css/practice.css        CSS bản cũ, mọi bộ chọn gắn tiền tố #practice, màu lấy từ token TTK
```

Nối phần ôn tập (07/12): khi tài khoản vào được app, `auth-gate.js` đặt
`window.__CCCM_AUTH = {u, n, r, role, uid, programs, expiresAt}` (giống bản cũ; `r: 'admin'` cho cả admin và QTV)
và phát sự kiện `cccm:auth-ready` với `{profile, backend}`. Sau khi tải xong câu hỏi: `window.CCCM.bank = {meta, SUBJECTS, META, DATA, CCHN_DATA, CCHNQLQ_DATA}`
và sự kiện `cccm:bank-ready`. `practice.js` khi đó ẩn `#contentSlot`, nạp khung + CSS vào `<div id="practice">` trong `#appMain`,
kéo tiến độ của tài khoản về (mục 6), đặt `window.__CCCM_PRACTICE = {bank (bản sao), uid, programs, onChange, onAnswer, onExam}` rồi nạp `ontap.js`.
`ontap.js` gọi `onChange(khoá)` mỗi lần ghi / xoá localStorage, `onAnswer(môn, câu, đúng?)` khi hiện đáp án ở Luyện đề, `onExam(môn, kết quả)` khi nộp bài;
nó gắn thêm `refresh(khoá)` để lớp đồng bộ báo dữ liệu vừa gộp (nạp lại biến `P` trong bộ nhớ, vẽ lại màn đang xem).
`window.CCCM.flushProgress()` gửi nốt phần chưa đồng bộ — `auth-gate.js` gọi trước khi đăng xuất.
- Mã cũ tách tự động từ `OnTapCCCM-BanDayDu\index.html` build 2026-11-18 (không còn dữ liệu câu hỏi, danh sách tài khoản, cổng đăng nhập cũ). Sửa mã ôn tập từ nay sửa trực tiếp `ontap.js`, không tách lại.
- Mã cũ khai báo biến toàn cục nên chỉ khởi động 1 lần / trang: đăng xuất thì cất khung đi (sự kiện `cccm:app-leave`); vào lại app, đổi tài khoản, hay ngân hàng câu hỏi tải lại (đổi kỳ thi / vai trò) thì tải lại trang.
- Chỉ hiện kỳ thi được mở. Địa chỉ `#/kỳ-thi/môn/tab` như bản cũ (F5 giữ nguyên màn đang xem).
- Tiến độ vẫn ở localStorage như bản cũ nhưng tách theo tài khoản (`cccm.<uid>.<khoá>`) và tự đồng bộ lên Firestore (mục 6). Thẻ "Tiến độ & sao lưu" (mục "Dữ liệu & góp ý") hiện trạng thái đồng bộ + nút Đồng bộ ngay. Nút Xuất / Nhập tiến độ đọc được file xuất từ bản cũ; nhập xong thì tiến độ đó lên tài khoản ở lần gửi kế tiếp.
- Còn giữ như bản cũ, chờ GĐ2: admin/QTV sửa đáp án chỉ lưu trên máy; góp ý vẫn gửi về Google Sheet cũ (`FEEDBACK_URL` trong `ontap.js`, kèm email + tên người gửi).

Mọi thứ của bản online nằm trong thư mục này. Bản cũ giữ nguyên ở `D:\Claude\OnTapCccm\` (`index.html`, `_BaoMat\`; các gói ở `D:\Claude\OnTapCCCM-DongGoi\`) và không đổi gì trong thời gian chạy song song.

## 9. Giai đoạn

- [ ] **GĐ0 — Chuẩn bị**
  - [x] User tạo project Firebase `securities-certificate` (có Google Analytics).
  - [x] Bật Auth (Google + Email/Password) và tạo Firestore ở `asia-southeast1`. *(07/12: Google đã kiểm tra được từ ngoài; Email/Password theo user báo, sẽ rõ khi đăng ký thử)*
  - [x] Đăng ký Web app và gửi cấu hình `firebaseConfig`. Tên miền được phép: `localhost`, `securities-certificate.firebaseapp.com`, `securities-certificate.web.app`.
  - [x] Publish `firestore.rules` qua console. *(07/12: chưa đăng nhập thì đọc `users`, `bank` đều bị chặn — PERMISSION_DENIED)*
  - [ ] Cài Node.js + Firebase CLI.
  - [x] Chọn bản mới nhất làm dữ liệu nạp ban đầu: bản OneDrive `OnTapCCCM-BanDayDu\index.html` 18/11 (build 2026-11-18). Chỉ đọc, không sửa file cũ.
- [ ] **GĐ1 — Nền tảng**
  - [x] Đăng nhập / đăng ký / xác minh / khai báo / chờ duyệt. *(03/12: code xong, đã chạy thử toàn bộ luồng ở chế độ demo. 07/12: chạy với Firebase thật trên localhost:8125 — màn đăng nhập lên, không lỗi console; chờ user tạo admin đầu tiên và chạy danh sách thử trong HUONG-DAN-TRIEN-KHAI.md §2)*
  - [x] Vai trò + luật bảo mật. *(03/12: `firestore.rules` viết cho mọi collection mục 4; 07/12: đã publish; chặn đọc khi chưa đăng nhập đúng. Các nhánh khai báo / duyệt / sửa sẽ được thử qua luồng thật khi có admin)*
  - [ ] Nạp dữ liệu ban đầu; app đọc nội dung từ Firestore. *(07/12: code xong — tab Ngân hàng câu hỏi + app tải theo kỳ thi. Đã thử demo với bản 18/11: 25 phần, ghép lại trùng khớp file gốc; CCCM 1.866 / CCHN 487 / CCHN QLQ 509 câu (khớp cách bản cũ dựng môn); nạp lại cùng file → "giống hệt", sửa 1 câu → gửi 1 phần; tài khoản chỉ mở CCHN tải 10 phần, đọc phần CCCM bị chặn; đổi kỳ thi được mở → app tự tải thêm; đăng xuất xoá bản đệm. Còn: user publish lại `firestore.rules` rồi nạp thật trên trang quản trị)*
  - [x] Chuyển giao diện luyện / thi thử / lý thuyết của bản cũ sang dùng `window.CCCM.bank`. *(07/12: xong, xem mục 8 "Nối phần ôn tập". Đã thử demo: chọn kỳ thi → môn → Khái niệm (mở chương), Luyện đề (chọn đáp án, Danh sách / Từng câu), Thi thử (làm, nộp, chấm), Tiến độ (lịch sử, câu hay sai), CCHN Mốc số / Công thức / Review đề; F5 giữ màn; giao diện tối + khổ điện thoại; tài khoản chỉ mở CCHN chỉ thấy CCHN; đăng xuất → đăng nhập tài khoản khác trong cùng tab tải lại đúng. Không lỗi console. Chưa thử với Firebase thật)*
  - [x] Tiến độ theo tài khoản + nhập tiến độ từ bản cũ. *(07/12: tách localStorage theo tài khoản + đồng bộ lên Firestore + ghi `activity` / `qstats` / `exams` (mục 6). Đã thử demo:*
    - *Trả lời câu: chỉ vào hàng chờ, không gửi ngay. Nộp bài thi: ghi `exams` + `activity` sau ~4 giây.*
    - *Máy thứ hai (xoá sạch dữ liệu máy rồi mở lại): lấy lại đủ tiến độ, lịch sử thi.*
    - *Hai máy cùng sửa: cộng đúng số lượt từng câu, hợp đánh dấu, hợp lịch sử. Đồng bộ lặp lại không cộng trùng.*
    - *Xoá toàn bộ tiến độ: lan lên máy chủ. Câu trả lời trong lúc đang gửi: không mất, không trùng.*
    - *Đăng xuất gửi nốt hàng chờ. Lỗi mạng: báo trên thẻ, bấm lại gửi được.*
    - *Không lỗi console.*

    *Chưa thử: với Firebase thật; nhập file "Xuất tiến độ" thật của bản cũ. **Phải publish lại `firestore.rules`** (thêm quyền ghi lại `exams` của chính mình)*)
  - [x] Trang quản trị: duyệt tài khoản, tạo tài khoản, khoá, hạn dùng, vai trò. *(03/12: code xong + thử demo. 07/12: đã thử với Firebase thật — duyệt, tạo tài khoản, đổi vai trò QTV)*
  - [x] Chặn đăng nhập + xoá tài khoản. *(07/12: code xong, đã thử demo: chặn → bị đăng xuất ngay, đăng nhập lại bị từ chối; bỏ chặn; xoá → bị đăng xuất, đăng nhập lại ra màn khai báo. Cần publish lại `firestore.rules`)*
- [ ] **GĐ2 — Quản trị nội dung**
  - [ ] Sửa / thêm / xoá câu hỏi và lý thuyết, có lịch sử + khôi phục.
  - [ ] Upload Excel.
  - [ ] Hộp góp ý trong app.
- [ ] **GĐ3 — Thống kê**
  - [ ] Trang thống kê.
  - [ ] Nhật ký thao tác.
  - [ ] Xuất toàn bộ dữ liệu.
  - [ ] Thông báo chung.
- [ ] **GĐ4 — Gỡ bản cũ**
  - [ ] Build cuối có thông báo chỉ sang bản online.
  - [ ] Repo GitHub chuyển private / xoá nội dung.
  - [ ] Thay file trên OneDrive bằng file hướng dẫn.

## 10. Rủi ro và giới hạn

- Trong thời gian chạy song song, repo GitHub công khai và các file trên OneDrive vẫn để lộ toàn bộ câu hỏi. Chỉ hết khi làm xong GĐ4.
- Người đã được duyệt vẫn chép được nội dung đang xem — app web nào cũng vậy.
- Gói Spark không tự sao lưu → admin nên xuất dữ liệu định kỳ bằng nút trong trang quản trị.
- Tiến độ gửi theo nhịp ~5 phút. Nếu tắt máy / đóng trình duyệt ngay sau khi học (không kịp gửi lúc ẩn tab), phần chưa gửi nằm lại trên máy đó. Phần này được gửi ở lần mở app kế tiếp trên chính máy đó, không mất, nhưng máy khác chưa thấy ngay.
- `qstats` cho mọi tài khoản đang hoạt động cộng dồn (luật bảo mật không kiểm được từng con số). Một người cố tình sửa mã có thể làm lệch thống kê "câu hay sai", nhưng không đụng được tiến độ của người khác.
- Gói miễn phí giới hạn số email gửi mỗi ngày (xác minh, đặt mật khẩu) → khi tạo nhiều tài khoản thì chia làm nhiều đợt.
- Vùng lưu Firestore không đổi được sau khi tạo — phải chọn đúng `asia-southeast1` ngay từ đầu.
