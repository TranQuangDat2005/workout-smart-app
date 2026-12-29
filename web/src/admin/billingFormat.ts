export const money = (n: number | string) => Number(n).toLocaleString('vi-VN') + ' ₫';
export const dateText = (s: string) =>
  new Date(s).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
export const stateNames = {
  paid: 'Đã xác nhận',
  pending: 'Chờ thanh toán',
  creating: 'Đang tạo',
  cancelled: 'Đã hủy',
  failed: 'Lỗi tạo đơn',
  expired: 'Hết hạn',
};
export const modes = { demo: 'Thử nghiệm', live: 'payOS', off: 'Đã tắt', grant: 'Cấp thủ công' };
