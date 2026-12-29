import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { request } from '../account/storage';
import Admin from './Admin';
jest.mock('../account/storage', () => ({ request: jest.fn() }));
const api = request as jest.Mock;
const service = {
  id: 'groq',
  name: 'Groq',
  configured: true,
  enabled: true,
  models: ['model-a', 'model-b'],
  endpoint: null,
  keySource: 'env',
};
const report = {
  policy: { revision: 7, per_member: 20, per_day: 200, service: 'groq', model: 'model-a' },
  services: [
    service,
    {
      ...service,
      id: 'new',
      name: 'Other',
      models: ['custom'],
      endpoint: 'https://api.example.com/v1/chat/completions',
      keySource: 'stored',
    },
  ],
  canStoreKey: true,
  stats: { members: 2, locked: 0 },
  history: [{ day: '2026-12-27', used: 8, users: 1 }],
  members: [
    {
      id: 2,
      email: 'a@test.example',
      daily_limit: null,
      locked: false,
      used: 8,
      joined_at: '2026-12-27',
    },
  ],
};
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const fill = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const saved = async () => {
  await screen.findByText('Đã lưu thay đổi');
};
beforeEach(async () => {
  window.scrollTo = jest.fn();
  window.confirm = jest.fn(() => true);
  api
    .mockReset()
    .mockImplementation(async (_, value) => (value.action === 'list' ? report : { ok: true }));
  render(<Admin email="admin@test.example" logout={jest.fn()} error="" />);
  await screen.findByText('a@test.example');
});
test('edits limits and locks a member with a stale-state guard', async () => {
  click('Hạn mức');
  fill('Tổng lượt toàn dịch vụ', '0');
  click('Lưu hạn mức');
  await saved();
  expect(api).toHaveBeenCalledWith(
    'admin',
    expect.objectContaining({ per_day: 0, action: 'limits', revision: 7 }),
  );
  click('Thành viên');
  fill('Tìm theo email', 'a@test');
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith('admin', expect.objectContaining({ q: 'a@test' })),
  );
  click('Quản lý');
  fill('Hạn mức riêng mỗi ngày', '5');
  click('Lưu');
  await saved();
  expect(api).toHaveBeenCalledWith(
    'admin',
    expect.objectContaining({
      id: 2,
      action: 'member',
      locked: false,
      daily_limit: 5,
      wasLimit: null,
    }),
  );
  click('Quản lý');
  click('Khóa tài khoản');
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith('admin', expect.objectContaining({ id: 2, locked: true })),
  );
});
test('selects a default, edits built-ins, adds and removes a compatible service', async () => {
  click('Quản lý dịch vụ');
  fireEvent.click(screen.getAllByText('Đặt mặc định')[0]);
  await saved();
  expect(api).toHaveBeenCalledWith(
    'admin',
    expect.objectContaining({ action: 'default', model: 'model-b' }),
  );
  click('Cấu hình Groq');
  fill('Model, mỗi dòng một mã', 'model-a\nother');
  fill('Model mặc định', 'other');
  click('Lưu dịch vụ');
  await screen.findByRole('button', { name: 'Thêm dịch vụ' });
  expect(api).toHaveBeenCalledWith(
    'admin',
    expect.objectContaining({ action: 'service', useDefault: 'other' }),
  );
  click('Thêm dịch vụ');
  fill('Tên hiển thị', 'Custom');
  fill('URL gốc hoặc Chat Completions', 'https://chat.example.com');
  fill('Khóa API', 'synthetic-key');
  const file = screen.getByLabelText(/Hoặc nhập OpenAPI/);
  fireEvent.change(file, {
    target: {
      files: [
        {
          size: 5,
          text: async () =>
            JSON.stringify({
              openapi: '3.0.0',
              servers: [{ url: 'https://new.example.com/v1' }],
              paths: { '/chat/completions': { post: {} } },
            }),
        },
      ],
    },
  });
  await waitFor(() => expect(screen.getByLabelText('Khóa API')).toHaveValue(''));
  fill('Model, mỗi dòng một mã', 'demo');
  fill('Khóa API', 'synthetic-only');
  fireEvent.click(screen.getByLabelText('Dùng làm mặc định cho thành viên'));
  click('Lưu dịch vụ');
  await screen.findByRole('button', { name: 'Thêm dịch vụ' });
  expect(api).toHaveBeenCalledWith(
    'admin',
    expect.objectContaining({
      action: 'service',
      useDefault: 'demo',
      endpoint: 'https://new.example.com/v1/chat/completions',
    }),
  );
  click('Gỡ');
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      'admin',
      expect.objectContaining({ action: 'delete', id: 'new' }),
    ),
  );
});
test('shows update errors and does not carry the previous key to another address', async () => {
  click('Dịch vụ AI');
  click('Cấu hình Other');
  fill('URL gốc hoặc Chat Completions', 'https://another.example.com');
  click('Lưu dịch vụ');
  expect(await screen.findByText(/Cần nhập khóa mới/)).toBeVisible();
  fill('Khóa API', 'new-test-key');
  api.mockRejectedValueOnce(Error('Phiên đã thay đổi'));
  click('Lưu dịch vụ');
  expect(await screen.findByText('Phiên đã thay đổi')).toBeVisible();
  expect(screen.getByLabelText('Khóa API')).toHaveValue('');
  click('Quay lại');
  click('Tổng quan');
  click('Làm mới');
});

test('probes only after clicking the test action', async () => {
  click('Dịch vụ AI');
  click('Thử AI · 1 lượt');
  expect(await screen.findByText('Đã nhận phản hồi từ model mặc định.')).toBeVisible();
  expect(api).toHaveBeenCalledWith(
    'admin',
    expect.objectContaining({ action: 'test', revision: 7 }),
  );
});

test.each(['', '-2', '0.5', '2e2', '1000001'])('rejects invalid service quota %s', (value) => {
  click('Hạn mức');
  fill('Tổng lượt toàn dịch vụ', value);
  click('Lưu hạn mức');
  expect(screen.getByLabelText('Tổng lượt toàn dịch vụ')).toHaveFocus();
  expect(screen.getByRole('alert')).toBeVisible();
  expect(api).not.toHaveBeenCalledWith('admin', expect.objectContaining({ action: 'limits' }));
});
test('blocks duplicate models before saving a provider', () => {
  click('Quản lý dịch vụ');
  click('Cấu hình Groq');
  fill('Model, mỗi dòng một mã', 'model-a\nmodel-a');
  click('Lưu dịch vụ');
  expect(screen.getByLabelText('Model, mỗi dòng một mã')).toHaveFocus();
  expect(screen.getByRole('alert')).toHaveTextContent(/bị lặp/i);
  expect(api).not.toHaveBeenCalledWith('admin', expect.objectContaining({ action: 'service' }));
});

test('opens the admin menu and restores focus after choosing an action', () => {
  const toggle = screen.getByRole('button', { name: 'Mở điều hướng' });
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', {name:'Đóng điều hướng'})).toHaveFocus();
  click('Thành viên');
  expect(screen.getByRole('heading',{name:'Thành viên', level:1})).toBeInTheDocument();
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(toggle).toHaveFocus();
  fireEvent.click(toggle);
  fireEvent.keyDown(window, {key:'Escape'});
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
});
