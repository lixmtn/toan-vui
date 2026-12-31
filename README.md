# Toán Vui 🐣

App iPad (PWA, chạy offline) giúp bé 2.5–5 tuổi học **tách số, cộng, trừ trong phạm vi 10**.
Bài đi theo thứ tự **Thật → Hình → Số**: đồ vật trước, rồi chấm tròn, ký hiệu `+ − =` để cuối cùng.

## Trò chơi
| Trò | Dạy gì | Bé |
|---|---|---|
| 👀 Nhìn nhanh | thấy số lượng ngay, không cần đếm (dice, khung 5+k) | cả 2 |
| 🍓 Chia 2 đĩa | tách số bằng tay, tìm nhiều cách tách, sơ đồ tách số | cả 2 |
| 🥣 Trốn trong chén | phần còn thiếu `N = k + ?` | cả 2 |
| 🏠 Ngôi nhà số | các cặp số cộng lại bằng N, có chấm gợi ý trên mái | bé lớn |
| 🔟 Khung 10 ô | làm đầy 5 / 10 (chạm để điền → đoán trước) | cả 2 |
| 🐦 Thêm vào | phép cộng có câu chuyện, gợi ý **đếm tiếp** | cả 2 |
| 👾 Bớt đi | cho quái vật Măm ăn, còn lại mấy | cả 2 |

- Độ khó tự điều chỉnh: đúng ngay lần đầu 3 lượt liền thì lên cấp, sai nhiều thì xuống cấp. Phụ huynh chỉnh tay được.
- Không bị phạt khi sai: sai 2 lần thì gà Bông cùng đếm từng cái với bé.
- Chơi xong 5 lượt được 1 bông hoa cho "Vườn của bé".
- Phụ huynh: giữ ⚙️ 1 giây để đổi tên, giọng đọc, cấp độ, xem mẹo chơi cùng con.

## Giọng đọc
Mọi câu app nói được thu sẵn **một lần** bằng Gemini TTS (giọng Kore, cô giáo miền Nam) → `audio/vi/<hash>.mp3` + `audio/vi/index.json`.
App ghép các câu khi phát (Web Audio), chạy offline; câu nào chưa có file thì đọc bằng giọng iPad.

Thêm/sửa câu nói trong `app.js` → thêm template vào `corpus()` trong `tools/gen_voice.py` rồi chạy:
```
python3 tools/gen_voice.py --dry   # đếm câu còn thiếu
JOBS=16 python3 -u tools/gen_voice.py
```
Chỉ câu mới mới tốn tiền (~$0.0003/câu). Key đọc từ `~/Documents/key/.env` (`gemini_test_key`), không nằm trong repo.

## Chạy thử
```
python3 -m http.server 8795
```
Phát hành bản mới: tăng `V` trong `sw.js` rồi push lên.
