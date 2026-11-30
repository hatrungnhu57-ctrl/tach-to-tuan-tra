# ỨNG DỤNG TÁCH TỔ TUẦN TRA - KẾ HOẠCH TUẦN CSGT (MẪU 03/TT)

Ứng dụng tự động đọc Kế hoạch tuần tra, kiểm soát giao thông tổng thể (File PDF Mẫu số 03/TT của Bộ Công an), tự động quét và lọc ra các ca trực thuộc **Tổ Trà Vinh** (hoặc bất kỳ Tổ nào), tự động gộp dòng ngày/thứ để bảng biểu gọn gàng, rõ ràng, giúp cán bộ chiến sĩ dễ dàng tra cứu và ghi vào **Sổ Nhật ký tuần tra (NKTT)**.

---

## 🌟 TÍNH NĂNG NỔI BẬT

1. **Tự động lọc ca trực chính xác:**
   - Quét toàn bộ các ca/tổ trong tuần (Thứ 2 đến Chủ Nhật).
   - Tự động nhận diện ca trực khi có từ 1 đến nhiều cán bộ thuộc Tổ Trà Vinh tham gia.
   - Loại bỏ các ca trực của các địa bàn/tổ khác, giúp giảm bớt tài liệu cồng kềnh (từ ~70 trang xuống chỉ còn các ca của Tổ mình).

2. **Gộp dòng ngày/thứ thông minh:**
   - Cột ngày/tháng được gộp lại (merge cell) cho từng ngày, không lặp lại `Thứ hai`, `Thứ ba` nhiều lần, giúp giao diện bảng trực quan, khoa học.

3. **Xuất file Word (.docx) chuẩn Mẫu số 03/TT:**
   - Tạo file Word hoàn chỉnh gồm: Quốc hiệu, Tiêu ngữ, Tên cơ quan, Căn cứ pháp lý, Bảng 6 cột chuẩn quy định, Mục 2 (Nhiệm vụ khác), Nơi nhận và Chữ ký Lãnh đạo Đội / Phòng.
   - Khổ giấy ngang A4, phông chữ Times New Roman chuẩn in ấn.
   - **Tên cán bộ in đậm**, **chức danh in thường**, **biển số xe in đậm**, **lý trình Km hiển thị dạng chỉ số trên**.

4. **Chạy trực tiếp 100% Offline hoặc Trình duyệt Web:**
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

## 👥 DANH SÁCH 13 CÁN BỘ TỔ TRÀ VINH (MẶC ĐỊNH)

1. Nguyễn Hoàng Tuấn (Thiếu tá)
2. Đường Thanh Truyền (Thiếu tá)
3. Thạch Sô Ran Thi (Trung tá)
4. Võ Hoàng Tuấn (Trung tá)
5. Nguyễn Thị Ửng (Trung tá)
6. Lý Thị Hồng Lài (Trung tá)
7. Lý Trường Giang (Thiếu tá)
8. Nguyễn Vũ Cường (Thiếu tá)
9. Nguyễn Văn Nhiệm (Đại uý)
10. Phạm Lê Duy (Đại uý)
11. Lê Hà Phương (Đại uý)
12. Võ Văn Việt (Đại uý)
13. Hà Trung Nhu (Thượng uý)
