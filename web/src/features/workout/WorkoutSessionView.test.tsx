import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WorkoutSessionView from './WorkoutSessionView';

const initial = {
  id: 's1',
  date: '2026-11-23',
  title: 'Thứ hai',
  status: 'active' as const,
  startedAt: '2026-11-23T01:00:00Z',
  snapshot: [{ exerciseId: 'push-up', sets: 1, reps: 10, restSeconds: 60 }],
  sets: [],
};
const library = [{
  id: 'push-up', name: 'Chống đẩy', muscleGroup: 'Ngực', equipment: 'Cơ thể', measureType: 'reps' as const,
}, {
  id: 'bench-press', name: 'Đẩy ngực', muscleGroup: 'Ngực', equipment: 'Tạ', measureType: 'reps' as const,
}, {
  id: 'plank', name: 'Plank', muscleGroup: 'Bụng', equipment: 'Cơ thể', measureType: 'duration' as const,
}];

beforeEach(() => localStorage.clear());

test('records actual results before starting rest and completes the session', async () => {
  const onFinish = jest.fn();
  render(<WorkoutSessionView initial={initial} library={library} onBack={jest.fn()} onFinish={onFinish} />);
  fireEvent.change(screen.getByLabelText('Số lần thực tế'), { target: { value: '12' } });
  fireEvent.change(screen.getByLabelText('Tạ (kg)'), { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText('RPE'), { target: { value: '8' } });
  fireEvent.change(screen.getByLabelText('RIR'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Mức đau'), { target: { value: '1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Hoàn thành hiệp 1' }));

  expect(await screen.findByText(/Hiệp 1: 12 lần · 5 kg · RPE 8 · RIR 2 · đau 1/)).toBeInTheDocument();
  expect(screen.getByText(/Nghỉ còn/)).toBeInTheDocument();
  expect(localStorage.getItem('workoutsmart.web.workout-sessions.v1')).toContain('"reps":12');

  fireEvent.click(screen.getByRole('button', { name: 'Kết thúc buổi' }));
  await waitFor(() => expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' })));
});

test('corrects the same set without duplication or restarting rest', async () => {
  render(<WorkoutSessionView initial={initial} library={library} onBack={jest.fn()} onFinish={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Hoàn thành hiệp 1' }));
  await waitFor(()=>expect(localStorage.getItem('workoutsmart.web.workout-sessions.v1')).not.toBeNull());
  const originalCompletedAt = JSON.parse(localStorage.getItem('workoutsmart.web.workout-sessions.v1')!)[0].sets[0].completedAt;
  fireEvent.click(await screen.findByRole('button', { name: 'Bỏ qua' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sửa hiệp 1 Chống đẩy' }));
  fireEvent.change(screen.getByLabelText('Số lần thực tế'), { target: { value: '14' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu chỉnh sửa hiệp 1' }));

  expect(await screen.findByText(/Hiệp 1: 14 lần/)).toBeInTheDocument();
  expect(screen.queryByText(/Nghỉ còn/)).not.toBeInTheDocument();
  await waitFor(()=>expect(JSON.parse(localStorage.getItem('workoutsmart.web.workout-sessions.v1')!)[0].sets[0].reps).toBe(14));
  const stored = JSON.parse(localStorage.getItem('workoutsmart.web.workout-sessions.v1')!);
  expect(stored[0].sets).toHaveLength(1);
  expect(stored[0].sets[0]).toMatchObject({ reps: 14, completedAt: originalCompletedAt });
});

test('persists one set for a rapid double-submit', async () => {
  const user = userEvent.setup();
  render(<WorkoutSessionView initial={initial} library={library} onBack={jest.fn()} onFinish={jest.fn()} />);
  await user.dblClick(screen.getByRole('button', { name: 'Hoàn thành hiệp 1' }));
  await waitFor(()=>expect(localStorage.getItem('workoutsmart.web.workout-sessions.v1')).not.toBeNull());
  const stored = JSON.parse(localStorage.getItem('workoutsmart.web.workout-sessions.v1')!);
  expect(stored).toHaveLength(1);
  expect(stored[0].sets).toHaveLength(1);
});

test('rejects invalid pain without persisting a set', () => {
  render(<WorkoutSessionView initial={initial} library={library} onBack={jest.fn()} onFinish={jest.fn()} />);
  fireEvent.change(screen.getByLabelText('Mức đau'), { target: { value: '11' } });
  fireEvent.click(screen.getByRole('button', { name: 'Hoàn thành hiệp 1' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Mức đau · Nhập từ 0 đến 10.');
  expect(localStorage.getItem('workoutsmart.web.workout-sessions.v1')).toBeNull();
});

test('persists skip and focus controls without changing the start snapshot', async () => {
  render(<WorkoutSessionView initial={initial} library={library} onBack={jest.fn()} onFinish={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua bài' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Đã bỏ qua');
  let stored = JSON.parse(localStorage.getItem('workoutsmart.web.workout-sessions.v1')!)[0];
  expect(stored.skippedExerciseIds).toEqual(['push-up']);
  expect(stored.snapshot[0].exerciseId).toBe('push-up');

  fireEvent.click(screen.getByRole('button', { name: 'Tập lại bài' }));
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Tập trung' }));
  expect(await screen.findByText('Chế độ tập trung đang bật')).toBeInTheDocument();
  stored = JSON.parse(localStorage.getItem('workoutsmart.web.workout-sessions.v1')!)[0];
  expect(stored.focusedExerciseId).toBe('push-up');
  fireEvent.click(screen.getByRole('button', { name: 'Hiện tất cả bài' }));
  await waitFor(() => expect(screen.queryByText('Chế độ tập trung đang bật')).not.toBeInTheDocument());
});

test('substitutes with an active same-measure exercise and keeps audit', async () => {
  render(<WorkoutSessionView initial={initial} library={library} onBack={jest.fn()} onFinish={jest.fn()} />);
  await userEvent.selectOptions(screen.getByLabelText('Thay bằng'), 'bench-press');
  fireEvent.click(screen.getByRole('button', { name: 'Thay bài' }));
  expect(await screen.findByRole('heading', { name: 'Đẩy ngực' })).toBeInTheDocument();
  expect(screen.getByText('Thay cho Chống đẩy')).toBeInTheDocument();
  const stored = JSON.parse(localStorage.getItem('workoutsmart.web.workout-sessions.v1')!)[0];
  expect(stored.snapshot[0].exerciseId).toBe('push-up');
  expect(stored.substitutions[0]).toMatchObject({
    originalExerciseId: 'push-up',
    replacement: { exerciseId: 'bench-press', sets: 1, reps: 10 },
  });
});
