import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { attachAccount } from '../../account/storage';
import { customConnections, disconnectCustom } from '../../account/customAI';
import { createCustomExercise, initialSchedule } from '../../domain/schedule';
import AssistantPanel from './AssistantPanel';

const profile = {
  displayName: 'Sample',
  age: 30,
  sex: 'male' as const,
  activityLevel: 'moderate' as const,
  heightCm: 175,
  weightKg: 64,
  goalType: 'maintain' as const,
  timezone: 'Asia/Ho_Chi_Minh',
};
const schedule = createCustomExercise(initialSchedule(), {
  name: 'Squat',
  muscleGroup: 'Đùi',
  equipment: 'Tạ',
  measureType: 'reps',
});
const email = 'week@example.test';
const button = (name: string) => screen.getByRole('button', { name });
const fill = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const original = global.fetch;
afterEach(() => {
  for (const p of customConnections(email)) disconnectCustom(email, p.id);
  attachAccount(undefined);
  global.fetch = original;
});

test('imports a new destination, clears the previous key and previews the week before one save', async () => {
  attachAccount({ email, version: 1, documents: {}, assistant: { providers: [] } });
  const week = { op: 'week', days: [[['Squat', 3, 10, 45]], [], [], [], [], [], []] };
  const fetcher = jest
    .fn()
    .mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'WS_EDIT ' + JSON.stringify(week) }),
    });
  global.fetch = fetcher;
  const save = jest.fn().mockResolvedValue(undefined);
  render(
    <AssistantPanel
      profile={profile}
      schedule={schedule}
      exerciseLibrary={schedule.library}
      onScheduleSaved={save}
      onProfileSaved={jest.fn()}
      onNutritionSaved={jest.fn()}
      onClose={jest.fn()}
      onOpenSettings={jest.fn()}
    />,
  );
  fireEvent.click(button('Kết nối AI'));
  fill('URL gốc hoặc Chat Completions', 'https://old.example.com');
  fill('Khóa API riêng', 'old-test-only');
  const upload = screen.getByLabelText(/Nhập từ tệp/);
  const sendFile = (source: string) =>
    fireEvent.change(upload, {
      target: { files: [{ text: async () => source, size: source.length }] },
    });
  sendFile('broken');
  expect(await screen.findByRole('alert')).toHaveTextContent('Tệp JSON không hợp lệ');
  sendFile(
    JSON.stringify({
      openapi: '3.0.0',
      servers: [{ url: 'https://new.example.com/v1' }],
      paths: { '/chat/completions': { post: {} } },
    }),
  );
  expect(
    await screen.findByText('https://new.example.com/v1/chat/completions'),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Khóa API riêng')).toHaveValue('');
  fill('Mã mô hình', 'new/mini');
  fill('Khóa API riêng', 'new-test-only');
  fireEvent.click(button('Kết nối và chọn mô hình'));
  fireEvent.click(button('Lên lịch cả tuần'));
  expect(screen.getByLabelText('Hồ sơ')).toBeChecked();
  expect(screen.getByLabelText('Dinh dưỡng')).not.toBeChecked();
  fireEvent.click(button('Chọn cả 4'));
  fireEvent.click(screen.getByLabelText('Dinh dưỡng'));
  fireEvent.click(button('Xong'));
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByLabelText('Tin nhắn cho trợ lý'), { key: 'Enter' });
  const confirm = await screen.findByRole('button', { name: 'Xác nhận tất cả' });
  const request = JSON.parse(fetcher.mock.calls[0][1].body);
  expect(request.apiKey).toBe('new-test-only');
  expect(JSON.parse(request.prompt.slice(4)).data.nutrition).toBeUndefined();
  expect(screen.getAllByRole('listitem')).toHaveLength(7);
  fireEvent.click(button('Chi tiết cả tuần'));
  expect(screen.getByText(/Squat · 3 hiệp/)).toBeVisible();
  fireEvent.click(button('So với lịch hiện tại'));
  expect(screen.getAllByText('Hiện tại · Nghỉ')).toHaveLength(7);
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(confirm);
  expect(await screen.findByText(/Đã lưu/)).toBeInTheDocument();
  expect(save).toHaveBeenCalledTimes(1);
});
