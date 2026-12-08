# WebPWA Tin học 12 – TIN12 NEXUS (v2.1)

## 1. Cấu trúc dự án

- `index.html`: giao diện ứng dụng.
- `style.css`: giao diện, responsive và trạng thái focus.
- `script.js`: ngân hàng câu hỏi, làm bài, chấm điểm, nạp DOCX/Text và lưu trữ.
- `questions.json`: ngân hàng câu hỏi mặc định hiện có.
- `sw.js`: Service Worker và Cache Storage.
- `manifest.json`: cấu hình cài đặt PWA.
- `icons/`: biểu tượng ứng dụng 192px và 512px.
- `De_Thi_Mau_Tin12.docx`: tài liệu Word mẫu để thử chức năng nạp đề.

## 2. Chạy thử trên máy tính

Không mở trực tiếp `index.html` bằng `file://`. Hãy chạy qua máy chủ cục bộ:

```bash
python -m http.server 8000
```

Sau đó mở:

```text
http://localhost:8000
```

Có thể dùng máy chủ tĩnh tương đương. Service Worker hoạt động trong secure context như HTTPS hoặc localhost.

## 3. Nạp đề

Ứng dụng hỗ trợ:

- Chọn tệp Word `.docx`.
- Dán văn bản sao chép từ PDF, sách hoặc website.

Ứng dụng không tải trực tiếp tệp PDF. Khi sử dụng PDF, hãy sao chép phần văn bản đề thi và dán vào ô văn bản.

### Định dạng trắc nghiệm

```text
Câu 1: Nội dung câu hỏi?
A. Phương án A
B. Phương án B
C. Phương án C
D. Phương án D
Đáp án: B
Giải thích: Nội dung giải thích.
```

Có thể viết A–D trên cùng một dòng nếu các nhãn được phân tách rõ:

```text
Câu 1: Nội dung câu hỏi? A. Phương án A B. Phương án B C. Phương án C D. Phương án D
Đáp án: B
```

### Định dạng Đúng/Sai

```text
Câu 2: Mỗi phát biểu sau đây đúng hay sai?
a) Nhận định a (Đúng)
b) Nhận định b (Sai)
c) Nhận định c (Đúng)
d) Nhận định d (Sai)
```

Hoặc dùng đáp án tổng hợp:

```text
Câu 2: Mỗi phát biểu sau đây đúng hay sai?
a) Nhận định a
b) Nhận định b
c) Nhận định c
d) Nhận định d
Đáp án: a - Đ, b - S, c - Đ, d - S
```

Dòng đáp án tổng hợp có thể đặt sau phần giải thích.

### Quy tắc an toàn khi nạp

- Trắc nghiệm phải có đủ A, B, C, D và một đáp án xác định.
- Đúng/Sai phải có đủ a, b, c, d và đáp án cho từng ý.
- Không tự mặc định đáp án khi thiếu dữ liệu.
- Nếu phát hiện câu lỗi, ứng dụng không nạp một phần đề; hãy sửa nguồn và nạp lại.
- Nội dung câu hỏi được hiển thị dưới dạng văn bản, không thực thi HTML/JavaScript từ đề nhập.
- Tệp DOCX giới hạn 20 MB; XML trích xuất giới hạn 40 MB và từ chối tỷ lệ giải nén bất thường.

## 4. Lưu trữ

Đề tùy chỉnh được lưu trong `localStorage` trên thiết bị. Bản sửa dùng khóa gói `tin12_custom_exam_bundle` để lưu đề và tiêu đề cùng một lần ghi; vẫn có thể đọc định dạng hai khóa cũ để tương thích.

Xóa dữ liệu website/trình duyệt có thể xóa đề tùy chỉnh đã lưu. Hãy giữ bản Word nguồn nếu cần dùng lại.

## 5. PWA và ngoại tuyến

- Service Worker lưu các tài nguyên cốt lõi của ứng dụng.
- Cache ứng dụng sử dụng namespace `tin12-pwa-cache-`.
- Khi cập nhật, phiên bản cache hiện tại là `tin12-pwa-cache-v3`.
- Service Worker chỉ dọn các cache cũ thuộc namespace Tin12, không xóa cache của ứng dụng khác.
- Để kiểm thử ngoại tuyến, trước hết mở ứng dụng khi có Internet, chờ tải hoàn tất, sau đó ngắt mạng và mở lại ứng dụng.

Lưu ý: bản sửa đã kiểm tra logic Service Worker bằng kiểm thử mô phỏng; chưa xác nhận thao tác bật Chế độ máy bay trên điện thoại thật.

## 6. Phạm vi chưa hoàn thành

- `questions.json` vẫn có 6 câu (4 trắc nghiệm, 2 Đúng/Sai). Chưa tự bổ sung 14 câu còn thiếu vì chưa có nguồn kiến thức Tin học 12 được cung cấp và phê duyệt.
- Công thức trắc nghiệm 0,25 điểm/câu và quy đổi tổng về thang 10 được giữ nguyên, chờ giáo viên xác nhận chính sách chấm điểm tổng hợp.
- Cần kiểm thử trực tiếp trên Chrome/Android và Safari/iOS, đặc biệt là DOMParser, cài đặt PWA và hoạt động ngoại tuyến.

## 7. Triển khai GitHub Pages

1. Đưa các tệp trong thư mục dự án lên repository.
2. Đặt `index.html` tại thư mục gốc của nguồn GitHub Pages.
3. Vào Settings → Pages.
4. Chọn branch triển khai và thư mục `/ (root)`.
5. Mở URL HTTPS được GitHub Pages cấp.
6. Mở ứng dụng trực tuyến ít nhất một lần để Service Worker cài đặt và cache tài nguyên.
7. Sau đó mới thử cài ứng dụng và kiểm tra ngoại tuyến.


## 8. Phiên bản giao diện

- Concept: **TIN12 NEXUS**.
- Mô tả: Giao diện digital lab tối, xanh cyan và tím neon; bố cục top navigation và infographic dạng network.
- Hai phiên bản dùng cùng logic `script.js`, cùng `questions.json`, cùng Service Worker và cùng cấu trúc thư mục. Khác biệt nằm ở thiết kế giao diện, CSS, metadata màu PWA và biểu tượng ứng dụng.
