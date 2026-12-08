# Báo cáo sửa lỗi và kiểm thử – WebPWA Tin học 12 v2.1

## 1. Phạm vi

Bản sửa được thực hiện trên bản sao giải nén từ ZIP gốc. ZIP gốc không bị ghi đè. Không bổ sung câu hỏi hoặc thay đổi nội dung kiến thức trong `questions.json`.

## 2. Các hạng mục đã sửa

| Mã | Kết quả | Nội dung |
|---|---|---|
| F01 | Đã sửa | Bỏ đưa nội dung đề thi không tin cậy vào `innerHTML`; render bằng DOM và `textContent`. |
| F02 | Đã sửa | Không mặc định đáp án trắc nghiệm A; thiếu đáp án thì từ chối câu. |
| F03 | Đã sửa | Không mặc định nhận định Đúng; cần đáp án xác định. |
| F04 | Đã sửa | Bắt buộc đủ 4 phương án A–D. |
| F05 | Đã sửa | Bắt buộc đủ 4 nhận định a–d. |
| F06 | Đã sửa | ID câu được đánh tuần tự theo câu hợp lệ, không tính phần tiêu đề. |
| F07 | Đã sửa | Hỗ trợ phương án A–D trên cùng dòng và nhiều dòng. |
| F08 | Đã sửa | Đọc đáp án kể cả khi đáp án tổng hợp nằm sau phần giải thích. |
| F09 | Đã sửa | Parser trả lỗi theo câu; cơ chế nạp all-or-nothing, không âm thầm bỏ câu lỗi. |
| F10 | Chưa hoàn thành | Ngân hàng mặc định còn 6/20 câu; cần nguồn kiến thức được phê duyệt để bổ sung 14 câu. |
| F11 | Đã sửa | Service Worker chỉ xóa cache cũ thuộc namespace `tin12-pwa-cache-`. |
| F12 | Đã sửa | Bỏ đánh giá cố định “Xuất sắc”; dùng thông báo hoàn thành trung tính do chưa có ngưỡng xếp loại. |
| F13 | Đã nâng cấp, cần xác minh trình duyệt | Đọc DOCX theo ZIP central directory; dùng DOMParser để trích xuất đoạn, bảng, tab và ngắt dòng. Không hỗ trợ ZIP64/mã hóa. |
| F14 | Đã sửa | Xóa nội dung DOCX cũ trước khi đọc tệp mới; lỗi đọc không giữ dữ liệu cũ. |
| F15 | Đã sửa | Kiểm tra schema; lưu gói đề trong một khóa; hỗ trợ dữ liệu hai khóa cũ. |
| F16 | Đã cải thiện, cần kiểm thử thiết bị | Thêm media query, kích thước vùng bấm và xử lý tràn nội dung. |
| F17 | Đã cải thiện, cần kiểm thử trợ năng | Thêm dialog semantics, focus management, Escape và focus trap. |
| F18 | Đã nâng cấp, cần kiểm thử thiết bị | Cache có namespace, chỉ xử lý GET cùng origin trong scope, có fallback navigation. Chưa thử bật Chế độ máy bay thật. |
| F19 | Đã sửa | Đổi nhãn thành “Tỷ lệ điểm đạt được”, khớp công thức phần trăm điểm. |
| F20 | Giữ nguyên, chờ xác nhận | Giữ trọng số MC 0,25 và cách quy đổi hiện tại; cần giáo viên xác nhận chính sách điểm tổng. |

## 3. Kết quả kiểm thử tự động

### 3.1. Parser, schema và tính điểm

- 23/23 kiểm tra PASS.
- DOCX mẫu sau khi trích xuất văn bản: nhận diện 6/6 câu.
- ID kết quả: 1–6.
- MC cùng dòng: PASS.
- MC thiếu đáp án: bị từ chối, không tự chọn A.
- MC thiếu phương án: bị từ chối.
- Đúng/Sai inline: PASS.
- Đúng/Sai đáp án tổng hợp sau lời giải: PASS.
- Đúng/Sai thiếu nhận định hoặc thiếu đáp án: bị từ chối.
- Đáp án inline mâu thuẫn đáp án tổng hợp: bị từ chối.
- Dữ liệu HTML độc hại được giữ dạng chuỗi văn bản; code không còn gán `innerHTML` cho dữ liệu đề.
- Schema ngân hàng hiện tại: PASS.
- Các mức điểm Đúng/Sai 0/1/2/3/4 ý đúng: 0 / 0,1 / 0,25 / 0,5 / 1,0 – PASS.
- Trắc nghiệm đúng/sai: 0,25 / 0 – PASS.

### 3.2. Lưu trữ

- 5/5 kiểm tra PASS.
- 3/3 kiểm tra luồng nạp đề: nạp đề hợp lệ, từ chối đề lỗi mà giữ đề cũ, bắt lỗi quota khi ghi: PASS.
- Lưu/đọc gói đề mới: PASS.
- Khôi phục và xóa các khóa: PASS.
- Đọc dữ liệu định dạng cũ: PASS.
- Gói dữ liệu sai schema không được sử dụng; có thể fallback sang dữ liệu cũ hợp lệ: PASS.
- Lỗi ghi quota được bắt và báo ra: PASS.

### 3.3. Service Worker mô phỏng

- 4/4 kiểm tra mô phỏng PASS.
- Kích hoạt chỉ xóa cache cũ của Tin12.
- Cache của ứng dụng khác được giữ.
- Request ngoài origin không bị can thiệp.
- Request GET cùng origin trong scope được xử lý và cache.

### 3.4. DOCX ZIP

- 3/3 kiểm tra biên ZIP PASS: DOCX thử nghiệm nén stored, DOCX mẫu nén deflate và tệp không phải ZIP bị từ chối.
- 1/1 kiểm tra trích xuất DOCX mẫu PASS: đọc được `word/document.xml`, tìm thấy nội dung từ Câu 1 đến Câu 6.
- Phần DOMParser của trình duyệt chưa được xác minh bằng trình duyệt thật trong môi trường hiện tại.

### 3.5. Kiểm tra tĩnh và phục vụ HTTP

- JavaScript `script.js`: `node --check` PASS.
- Service Worker `sw.js`: `node --check` PASS.
- JSON `questions.json` và `manifest.json`: parse PASS.
- HTML parse: PASS.
- ID HTML trùng: 0.
- ID được JavaScript tham chiếu nhưng không tồn tại: 0.
- Inline handler không có hàm tương ứng: 0.
- CSS: 97 rule, 0 lỗi parse.
- Gán `innerHTML`/`outerHTML`/`insertAdjacentHTML` trong `script.js`: 0.
- Tài nguyên cốt lõi phục vụ qua HTTP localhost: HTTP 200.

## 4. Tổng hợp số lượng kiểm tra

- Parser/schema/tính điểm: 23 PASS.
- Storage: 5 PASS.
- Luồng nạp đề all-or-nothing: 3 PASS.
- Service Worker mô phỏng: 4 PASS.
- ZIP edge cases: 3 PASS.
- Trích xuất DOCX mẫu: 1 PASS.
- Kiểm tra tĩnh: 6 PASS.

Tổng cộng: 39 kiểm tra logic/luồng và DOCX ZIP PASS (23 parser/schema/tính điểm + 5 storage + 3 luồng nạp đề + 4 Service Worker mô phỏng + 3 ZIP edge cases + 1 trích xuất DOCX mẫu), cộng 6 kiểm tra tĩnh và 8 kiểm tra HTTP tài nguyên. Tổng cộng 53 điểm xác minh PASS theo phạm vi đã chạy.

## 5. Hạng mục NOT TESTED

- Không hoàn tất kiểm thử giao diện tương tác trên Chromium headless do tiến trình trình duyệt trong môi trường kiểm thử bị treo/time-out; không xem đây là lỗi của ứng dụng.
- Chưa kiểm thử DOMParser trong Chrome/Safari thực tế.
- Chưa kiểm thử cài đặt PWA trên Android/iOS.
- Chưa bật Chế độ máy bay để xác minh ngoại tuyến thực tế.
- Chưa triển khai lên repository GitHub Pages thật.
- Chưa kiểm thử với các tệp DOCX phức tạp, ZIP64, tệp mã hóa hoặc tài liệu có cấu trúc đặc biệt.

## 6. Kết luận

Bản v2.1 đã khắc phục nhiều lỗi logic trọng yếu của parser, việc tự mặc định đáp án, hiển thị nội dung không an toàn, quản lý cache và lưu đề. Tuy nhiên, đây chưa phải bản nghiệm thu hoàn chỉnh theo Rubric 10 điểm do ngân hàng mới có 6 câu, chưa có xác nhận chính sách điểm tổng và còn các kiểm thử thiết bị cần thực hiện.
