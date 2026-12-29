import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Plans, { Grant } from './Plans';
import Knowledge from './Knowledge';
import Payments from './Payments';
import Billing from '../account/Billing';
import { request } from '../account/storage';
import type { Report, Member } from './types';

jest.mock('../account/storage', () => ({
  request: jest.fn(),
  updateManagedStatus: async () => {},
}));
const api = request as jest.Mock;
const save = jest.fn().mockResolvedValue(true);
const plan = {
  id: 'plus',
  name: 'Plus',
  days: 30,
  amount: 49000,
  daily: 50,
  monthly: 500,
  listed: true,
  output_tokens: 4000,
  rag: true,
  routes: [],
  rpm: 5,
  token_cap: 90000,
};
const order = {
  code: '10000001',
  state: 'pending',
  mode: 'demo',
  email: 'demo@example.test',
  label: 'Plus',
  amount: 49000,
  days: 30,
  created_at: new Date().toISOString(),
  deadline: new Date().toISOString(),
};
const data = {
  plans: [plan],
  payment: { mode: 'demo', origin: '', configured: false, minutes: 15 },
  canStoreKey: true,
  orders: [order],
  sales: 0,
  revenue: '0',
  policy: { per_member: 20 },
  services: [{ id: 's', name: 'Service', models: ['fast'], enabled: true, configured: true }],
  articles: [{ id: 'doc', title: 'Bài tập', content: 'Nội dung mẫu', enabled: true }],
  coach: { brand: 'WorkoutSmart AI', prompt: '', enabled: true },
} as unknown as Report;
const props = { data, save, busy: false };
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
beforeEach(() => {
  save.mockClear();
  api.mockReset();
  window.confirm = jest.fn(() => true);
});

test('edits price and model access and distinguishes blank from zero', async () => {
  render(<Plans {...props} />);
  click('Chỉnh sửa Plus');
  fill('Giá (VND)', '20');
  click('Lưu gói');
  expect(save).not.toHaveBeenCalled();
  fill('Giá (VND)', '39000');
  fill('Lượt AI mỗi ngày', '0');
  fill('Lượt AI mỗi tháng', '');
  fireEvent.click(screen.getByLabelText('fast'));
  fireEvent.click(screen.getByLabelText('Hiển thị cho thành viên'));
  fireEvent.click(screen.getByLabelText('Dùng kho kiến thức khi trả lời'));
  click('Lưu gói');
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      amount: 39000,
      daily: 0,
      monthly: null,
      rag: false,
      routes: [{ service: 's', model: 'fast' }],
    }),
  );
  await screen.findByText('Tạo gói');
  click('Tạo gói');
  click('Quay lại');
});
test('grant uses the selected term', () => {
  render(
    <Grant
      m={{ id: 7, email: order.email, plan_id: 'plus', plan_until: order.deadline } as Member}
      plans={data.plans}
      busy={false}
      save={save}
    />,
  );
  fill('Số ngày', '10');
  click('Gia hạn');
  expect(save).toHaveBeenCalledWith({ action: 'grant', id: 7, plan: 'plus', days: 10 });
});
test('preview searches the approved index independently of model usage', async () => {
  api.mockResolvedValue([{ title: 'Bài tập', text: 'Trích dẫn' }]);
  render(<Knowledge {...props} />);
  fireEvent.click(screen.getByText('Thử tra cứu không tốn lượt AI'));
  fill('Câu hỏi thử', 'cơ tay');
  click('Tra cứu');
  await screen.findByText('Trích dẫn');
  expect(api).toHaveBeenCalledWith('admin', { action: 'retrieve', question: 'cơ tay' });
  fill('Tìm tài liệu', 'Bài');
  click('Sửa');
  click('Hủy');
  click('Thêm tài liệu');
  fill('Tiêu đề', 'Tài liệu mới');
  fill('Nội dung', 'Ví dụ');
  fireEvent.click(screen.getByLabelText('Cho AI tra cứu'));
  click('Lưu tài liệu');
  await screen.findByText('Thêm tài liệu');
  click('Xóa Bài tập');
  click('Lưu trợ lý');
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: 'article', enabled: false }));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: 'coach' }));
});
test('reviews only simulated orders and requires credentials in live mode', async () => {
  render(<Payments {...props} />);
  fill('Tìm đơn hàng', 'demo');
  click('Duyệt thử');
  click('Hủy đơn');
  expect(save).toHaveBeenCalledWith({ action: 'review', code: order.code, approve: true });
  fill('Kênh thanh toán', 'live');
  click('Lưu thanh toán');
  expect(screen.getByLabelText('Địa chỉ web công khai')).toHaveFocus();
  fill('Địa chỉ web công khai', 'https://fit.example.org');
  for (const label of ['Client ID', 'API Key', 'Checksum Key']) fill(label, 'test-only-value');
  click('Lưu thanh toán');
  await waitFor(() => expect(screen.getByLabelText('API Key')).toHaveValue(''));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ action: 'payment', mode: 'live' }));
});
test('shows the price for review and only submits after confirmation', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const listing = {
    plans: [plan],
    current: { id: 'free', name: 'Free', token_cap: 10000 },
    orders: [],
    mode: 'demo',
  };
  api.mockResolvedValueOnce(listing).mockResolvedValue({ ...listing, orders: [order] });
  render(<Billing email={order.email} />);
  click('Gói dịch vụ');
  await screen.findByText('Chọn Plus');
  click('Chọn Plus');
  click('Quay lại');
  click('Chọn Plus');
  expect(api).toHaveBeenCalledTimes(1);
  click('Tạo đơn thử');
  await screen.findByText(/Đã tạo đơn thử/);
  expect(api).toHaveBeenCalledWith(
    'billing',
    expect.objectContaining({ action: 'buy', mode: 'demo', plan: 'plus', amount: 49000 }),
  );
  click('Đóng gói dịch vụ');
  expect(screen.queryByRole('dialog')).toBeNull();
});
