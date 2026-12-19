# ỨNG DỤNG TÁCH TỔ TUẦN TRA - KẾ HOẠCH TUẦN CSGT (MẪU SỐ 03/74)

Ứng dụng tự động đọc Kế hoạch tuần tra, kiểm soát giao thông tổng thể (File PDF Mẫu số 03/74 của Bộ Công an), tự động quét và tách các ca trực thuộc **Tổ Trà Vinh** hoặc **Tổ Châu Thành** theo Tổ trưởng (người dẫn ca), tự động gộp dòng ngày/thứ để bảng biểu gọn gàng, rõ ràng, giúp cán bộ chiến sĩ dễ dàng tra cứu và ghi vào **Sổ Nhật ký tuần tra (NKTT)**.

---

## 🌟 TÍNH NĂNG NỔI BẬT

1. **Tự động phân loại ca theo Tổ trưởng:**
   - Quét toàn bộ các ca/tổ trong tuần (Thứ 2 đến Chủ Nhật).
   - Ca được phân về tổ mà **Tổ trưởng (người dẫn ca)** thuộc danh sách tổ đó (Tổ Trà Vinh hoặc Tổ Châu Thành); không còn lọc theo tên bất kỳ cán bộ nào có mặt trong ca.
   - Ca có Tổ trưởng không thuộc danh sách tổ nhưng có cán bộ trong tổ tham gia thì **tạm giữ** và cảnh báo cần xác nhận điều động; ca do Tổ trưởng tổ khác dẫn có cán bộ tổ mình đi kèm thì không đưa vào kế hoạch và cảnh báo kiểm tra điều động; ca xuất hiện ở nhiều tổ vẫn giữ nguyên (không cắt bớt) kèm cảnh báo.
   - Cột **Tổ Cảnh sát giao thông** trong mỗi ca giữ đủ toàn bộ cán bộ có trong ca (kể cả cán bộ ngoài danh sách Tổ), tên và chức vụ bị PDF cắt vỡ được ghép lại cho đúng, đánh số lại 1, 2, 3…
   - Bộ đọc PDF dùng toán tử vẽ chữ (operator list) của PDF.js, giữ nguyên văn số mét sau dấu `+` dưới dạng chỉ số trên (ví dụ Km `82`⁺⁷⁰⁰), không thay thế bằng mẫu/tuần trước.

2. **Gộp dòng ngày/thứ thông minh:**
   - Cột ngày/tháng được gộp lại (merge cell) cho từng ngày, không lặp lại `Thứ hai`, `Thứ ba` nhiều lần, giúp giao diện bảng trực quan, khoa học.

3. **Xuất file Word (.docx) đúng thể thức, lấy động từ KH tổng:**
   - Mã biểu mẫu (`Mẫu số 03/74`), ghi chú Thông tư, tên cơ quan/đội, ngày ban hành, tiêu đề, khoảng thời gian, căn cứ (mục 1), mục 2, chữ ký Lãnh đạo Phòng / Đội trưởng và Nơi nhận đều được trích từ chính file PDF gốc (không dùng nội dung mẫu cứng).
   - Bảng 6 cột chuẩn quy định, khổ giấy ngang A4, phông chữ Times New Roman chuẩn in ấn.
   - **Tên cán bộ in đậm**, **chức danh in thường**, **biển số xe in đậm**, **lý trình Km hiển thị dạng chỉ số trên**.

4. **Tự kiểm tra sau khi xuất Word (đối chiếu trực tiếp file thực tế với KH tổng):**
   - Phần mềm đọc lại `word/document.xml` của file `.docx` vừa tạo, đối chiếu từng ca với PDF gốc ở 8 trường: Ngày/tháng, Thành phần CBCS, Lực lượng phối hợp, Thời gian, Tuyến/địa bàn/lý trình, Hình thức TTKS, Nhiệm vụ/chuyên đề, Phương tiện/thiết bị kỹ thuật; đồng thời kiểm tra ca thiếu/thừa/trùng, ca xuất hiện ở nhiều tổ, thể thức văn bản và số mét chỉ số trên.
   - Nếu còn bất kỳ sai lệch nào, phần mềm cảnh báo rõ và **không báo thành công hoàn toàn**; chỉ báo khớp khi tất cả 8 trường và thể thức đều khớp.
   - Đồng thời rà **cấu trúc OOXML** của gói `.docx` (đủ thành phần `[Content_Types].xml`, `_rels`, `word/document.xml`…; giá trị `w:jc` hợp lệ theo `ST_Jc`; `w:pgMar` đủ thuộc tính bắt buộc kể cả `w:gutter`; thứ tự thẻ con của `w:trPr` và `w:tcMar` đúng schema ISO/IEC 29500) — mọi lỗi cấu trúc đều được tính vào sai lệch và chặn báo thành công.
   - Giao diện hiển thị cảnh báo phân loại ca (ca tạm giữ / điều động / nhiều tổ) để người dùng xác nhận trước khi dùng chính thức.

5. **Chạy trực tiếp 100% Offline hoặc Trình duyệt Web:**
   - Không gửi dữ liệu lên máy chủ ngoài, an toàn và bảo mật tuyệt đối cho tài liệu ngành.
   - Hỗ trợ cả **Windows**, **macOS**, và **Điện thoại di động**.

---

## 🖥️ HƯỚNG DẪN CHẠY OFFLINE TRÊN MÁY TÍNH (KHÔNG CẦN MẠNG)

### 🪟 Dành cho máy tính Windows:
1. Mở thư mục phần mềm trên máy tính.
2. **Kéo thả trực tiếp file PDF Kế hoạch tuần thả đè vào file `Chay_Tach_To_Offline.bat`**  
   *(hoặc nhấp đúp vào `Chay_Tach_To_Offline.bat` rồi kéo file PDF vào cửa sổ đen)*.
3. Phần mềm sẽ tự động chạy và tạo ngay file Word kết quả trong cùng thư mục!

### 🍎 Dành cho máy tính Mac (macOS):
1. Mở thư mục phần mềm trong Finder.
2. **Nhấp đúp vào file `Chay_Tach_To_Offline.command`**.
3. Kéo thả file PDF Kế hoạch tuần vào rồi bấm **Enter**.
4. File Word kết quả sẽ được tạo ngay lập tức!

### 🌐 Hoặc mở trực tiếp file `index.html` bằng trình duyệt (Chrome, Edge, Cốc Cốc, Safari):
- Nhấp đúp vào file **`index.html`** để dùng giao diện web trực quan ngay trên máy mà không cần mạng.
- Ở góc trên bên phải, bấm nút **Tổ Trà Vinh / Tổ Châu Thành** để chọn Tổ cần tách; nút **Cán bộ** cho phép sửa danh sách cán bộ riêng của từng Tổ (lưu trên máy).

### 🧑‍💻 Chạy bằng dòng lệnh (Python):
```
python3 split_schedule.py "duong/dan/file.pdf" --team TV
python3 split_schedule.py "duong/dan/file.pdf" --team CT
python3 split_schedule.py "duong/dan/file.pdf" --team ALL
```
- `--team TV`: tách Tổ Trà Vinh (mặc định, tên file `KH TTKS TỔ TPTV-<tuần>.docx`).
- `--team CT`: tách Tổ Châu Thành (tên file `KH TTKS TỔ CHÂU THÀNH-<tuần>.docx`).
- `--team ALL`: tách cả 2 Tổ và xuất 2 file Word riêng trong cùng thư mục.
- Sau khi xuất Word, chương trình tự đối chiếu file thực tế với KH tổng và in báo cáo `[OK]` (khớp đủ 8 trường) hoặc `[!] ... còn sai lệch` (kèm danh sách lỗi cần xử lý).
- Chạy không kèm tham số sẽ hỏi đường dẫn PDF và chọn Tổ (Enter = Tổ Trà Vinh, nhập `2` = Tổ Châu Thành, nhập `3` = cả 2 Tổ).
- Trên web app: nút chọn Tổ ở góc trên bên phải có mục **Cả 2 Tổ** — hiển thị **2 Kế hoạch riêng biệt** (bản Tổ Trà Vinh và bản Tổ Châu Thành, mỗi bản có tiêu đề riêng, khi in thì ngắt trang giữa 2 bản, không gộp chung). Nút **Xuất Word cả 2 Tổ (2 file)** tải về cùng lúc 2 file Word riêng; nút **Xuất file Word (.docx)** dùng cho Tổ đang chọn.

---

## 🚀 HƯỚNG DẪN ĐƯA LÊN GITHUB PAGES (DÙNG CHUNG CHO CẢ TỔ TRÊN ĐIỆN THOẠI)

Chỉ với vài thao tác kéo thả file trên trình duyệt:

### Bước 1: Tạo kho lưu trữ trên GitHub
1. Vào [github.com](https://github.com) -> Bấm dấu `+` chọn **New repository**.
2. Đặt tên: `tach-to-tuan-tra` -> Chọn **Public** -> Bấm **Create repository**.

### Bước 2: Tải file lên GitHub (Kéo thả chuột)
1. Bấm **uploading an existing file** (hoặc **Add file** -> **Upload files**).
2. Kéo thả 2 file **`index.html`** và **`app.js`** vào -> Bấm **Commit changes**.

### Bước 3: Kích hoạt GitHub Pages
1. Vào mục **Settings** -> Chọn **Pages** ở cột bên trái.
2. Tại mục **Branch**, chọn nhánh `main` và thư mục `/ (root)` -> Bấm **Save**.
3. Sau 1 phút, GitHub sẽ cấp link trang web: `https://<ten-tai-khoan>.github.io/tach-to-tuan-tra/`.
4. Anh em trong Tổ chỉ cần mở link trên điện thoại hoặc máy tính để nạp file PDF và tải file Word về dùng!

---

## 👥 DANH SÁCH CÁN BỘ TỔ TRÀ VINH (MẶC ĐỊNH)

1. Võ Hoàng Tuấn (Trung tá)
2. Nguyễn Thị Ửng (Trung tá)
3. Lý Thị Hồng Lài (Trung tá)
4. Lý Trường Giang (Thiếu tá)
5. Nguyễn Vũ Cường (Thiếu tá)
6. Nguyễn Văn Nhiệm (Đại uý)
7. Phạm Lê Duy (Đại uý)
8. Lê Hà Phương (Đại uý)
9. Võ Văn Việt (Đại uý)
10. Hà Trung Nhu (Thượng uý)
11. La Thanh Tâm (từ Tổ Duyên Hải)
12. Nguyễn Văn Tân (từ Tổ Càng Long)
13. Huỳnh Tuấn Kiệt (từ Tổ Cầu Kè)

---

## 👥 DANH SÁCH CÁN BỘ TỔ CHÂU THÀNH (MẶC ĐỊNH)

1. Mai Ngọc Hà
2. Nguyễn Hoàng Tuấn (từ Tổ Trà Vinh)
3. Võ Công Sơn
4. Huỳnh Văn Trung
5. Phạm Thanh Bình (Đội phó, phụ trách Tổ Trà Cú và Tổ Châu Thành)
