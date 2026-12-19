export const names = ["Bơ", "Mỡ", "Bánh Mì", "Sữa", "Khoai"],
  ids = ["bo", "mo", "banh", "sua", "khoai"];
export const cards = [
  ["Mèo Bùm", "Dùng Nồi Cơm ngay hoặc bị loại.", 1, "#cd3040"],
  [
    "Nồi Cơm",
    "Tự dùng khi rút Mèo Bùm. Bí mật đặt Mèo Bùm lại ở vị trí bạn chọn.",
    0,
    "#359472",
  ],
  [
    "Cướp Bài",
    "Chọn một người khác để lấy ngẫu nhiên 1 lá trên tay họ.",
    1,
    "#913555",
  ],
  [
    "Xem Trước",
    "Bí mật xem tối đa 3 lá trên cùng, giữ nguyên thứ tự.",
    0,
    "#79579b",
  ],
  ["Xáo Bài", "Xáo kín chồng bài rút.", 2, "#db5026"],
  ["Bỏ Lượt", "Kết thúc 1 lượt mà không rút bài.", 0, "#5272b2"],
  [
    "Đổi Bài",
    "Đổi toàn bộ bài còn trên tay với một người khác, dù số lá khác nhau.",
    3,
    "#bf3650",
  ],
  [
    "Tấn Công",
    "Chỉ dùng khi còn đúng 1 lượt. Kết thúc lượt không rút bài. Chọn một đối thủ chơi 2 lượt.",
    2,
    "#e79832",
  ],
  ["Rút Đáy", "Rút lá dưới cùng để kết thúc 1 lượt.", 3, "#26888a"],
  [
    "Đảo Chiều",
    "Đổi chiều và kết thúc 1 lượt. Khi chỉ còn 2 người, dùng như Bỏ Lượt.",
    1,
    "#fa6243",
  ],
  [
    "Lốc Xoáy",
    "Gom bài trên tay những người còn chơi, xáo và chia lại đều nhất có thể. Giữ nguyên chồng rút và bài bỏ.",
    2,
    "#a45aa0",
  ],
];

const slots = { 2: [0, 2], 3: [0, 1, 3], 4: [0, 1, 2, 3], 5: [0, 1, 2, 4, 3] };
export function seatSlot(j, self, n) {
  return slots[n][(j - self + n) % n];
}
