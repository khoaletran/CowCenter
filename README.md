# CowCenter · Bàn Bông Bùm!

Dùng Node.js 24. Trên Windows mở Choi-Meo-No.cmd để vào game. Đóng cửa sổ máy chủ để dừng.

Hoặc chạy `npm ci`, `npm start` và mở http://127.0.0.1:3457/. Chạy `npm test` để kiểm tra luật chơi.

## Chơi
Chọn Bơ, Mỡ, Bánh Mì, Sữa hoặc Khoai. Chơi ngay ghép người thật, chờ 10 giây từ người thứ hai hoặc bắt đầu ngay khi đủ 5. Mọi người có thể dùng cùng nhân vật. Tên trùng được thêm số ghế. Chơi với bot mở bàn 4 người. Phòng bạn bè nhận 2–5 người qua link hoặc mã, mỗi người tự chọn nhân vật. Chủ phòng bấm Bắt đầu để chia 24, 32, 40 hoặc 50 lá theo số ghế. Sau ván, bất kỳ người chơi nào cũng có thể mời nhóm chơi tiếp. Khi mọi người đã trả lời hoặc hết 30 giây, những người nhận lời trở về sảnh cùng mã. Bạn cũng có thể ghép trận mới hoặc rời bàn. Nút loa điều khiển tiếng lá bài, nút nốt nhạc điều khiển nhạc nền.

Mỗi người có 1 Nồi Cơm và 4 lá hành động. Chơi tùy số lá rồi rút hoặc dùng lá kết thúc lượt. Rút Mèo Bùm sẽ tự dùng Nồi Cơm để đặt lại Mèo Bùm ở vị trí bí mật. Không còn Nồi Cơm thì bị loại. Người cuối cùng thắng.

## Phạm vi
Phòng lưu trong RAM của một tiến trình. Tải lại cùng tab để giữ ghế. Khi đến lượt, người mất kết nối có 60 giây để quay lại trước khi bị loại. Mỗi lần loại một người sẽ bớt một Mèo Bùm, kể cả lá đang chờ đặt lại. Phòng hết hạn sau 30 phút không hoạt động hoặc khi máy chủ khởi động lại. Render chạy một Web Service với npm ci, npm start và PORT do Render cấp.

## Bàn chơi V4

Đồng xu dấu chân chạy tới vị trí đang chơi. Vệt sáng trên đường chỉ may cho biết chiều chơi. Khi đến lượt bạn, nhãn chồng rút chuyển màu vàng. Chạm chồng để rút, chạm xấp bên phải để xem bài bỏ. Chạm một lá rồi chọn ✓ hoặc kéo thẳng lên bàn. Với Cướp Bài, Đổi Bài và Tấn Công, chọn một người còn chơi bằng cách thả lá vào vòng sáng hoặc chạm ghế. Nút ? mở luật. Nút ⏭ chỉ bỏ qua hoạt ảnh trên máy bạn.

Tấn Công chỉ dùng khi còn đúng một lượt. Đối thủ được chọn nhận hai lượt, sau đó tiếp tục từ ghế của họ theo chiều hiện hành. Hai đồng xu biểu thị hai lượt. Với hai người còn chơi, Đảo Chiều hoạt động như Bỏ Lượt.

Nồi Cơm dùng tự động. Người được cứu chọn khe để đặt lại Mèo Bùm bằng cách chạm hoặc kéo rồi thả. Số 1 là trên cùng. Người khác chỉ thấy lá úp quay về chồng bài.

## Phòng nắng

Mặc định camera đặt sau vai thú bông. Nhấn biểu tượng mắt ở góc trên để ngồi sát bàn hoặc trở lại góc rộng. Giữ và kéo khoảng trống để nhìn quanh, thả tay để trở về. Hai góc nhìn dùng chung trạng thái ván chơi.

Blender/sunroom.py dựng bàn gỗ, thảm, ghế và phòng. public/nursery.mjs tạo bề mặt vải, vân gỗ và ánh nắng khi chạy. Nút đổi góc nhìn cần WebGL.

## Dựng lại bằng Blender 5.2

Chạy tại thư mục dự án. Các lệnh tạo lại tệp Blender trong Blender/ và tài nguyên trình duyệt trong public/v4/. Không cần dựng lại trước khi chơi.

```
blender -b --factory-startup --python-exit-code 1 -P Blender/cast.py
blender -b --factory-startup --python-exit-code 1 -P Blender/studio.py
blender -b --factory-startup --python-exit-code 1 -P Blender/toys.py --
```

Thêm số 0 đến 10 sau -- để dựng riêng từng cảnh, ví dụ -- 5 cho Bỏ Lượt. Blender/cast.py dùng hình cơ sở trong bo.py, studio.py dùng phần đồ gỗ trong lounge.py. Các PNG card-0 đến card-11 giữ nguyên tranh V3. Máy chủ tính luật trong game.mjs. public/stage.mjs phát các đoạn Blender theo sự kiện công khai. public/table.mjs điều khiển xương và xếp bài úp theo số lượng. public/plush.mjs thêm sợi lông lúc chạy WebGL. Chế độ giảm chuyển động của hệ điều hành tắt cảnh triệu hồi.
