export const rentalLabels = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  ready_for_pickup: 'Sẵn sàng bàn giao',
  renting: 'Đang thuê',
  returned: 'Đã trả thiết bị',
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy',
  expired: 'Hết hạn giữ chỗ',
};

export const rentalDate = (value) =>
  new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Bangkok' });
