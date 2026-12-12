import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import WorkoutStatistics from './WorkoutStatistics';

const now = new Date('2026-11-28T12:00:00Z');
const names: Record<string, string> = { squat: 'Squat', 'push-up': 'Chống đẩy' };
const exerciseName = (id: string) => names[id] ?? 'Bài tập không xác định';

function session(id: string, date: string, status: 'completed' | 'active', sets: Array<Record<string, unknown>>) {
  return { id, date, title: `Buổi ${id}`, status, startedAt: `${date}T01:00:00Z`, snapshot: [], sets };
}

function seed() {
  localStorage.setItem('workoutsmart.web.workout-sessions.v1', JSON.stringify([
    session('a', '2026-11-23', 'completed', [
      { exerciseId: 'squat', setNumber: 1, reps: 1, weightKg: 120, completedAt: '2026-11-23T01:10:00Z' },
    ]),
    session('b', '2026-11-24', 'completed', [
      { exerciseId: 'squat', setNumber: 1, reps: 10, weightKg: 100, completedAt: '2026-11-24T01:10:00Z' },
      { exerciseId: 'push-up', setNumber: 1, reps: 10, weightKg: 0, completedAt: '2026-11-24T01:20:00Z' },
    ]),
    session('c', '2026-11-25', 'completed', [
      { exerciseId: 'squat', setNumber: 1, reps: 10, weightKg: 100, completedAt: '2026-11-25T01:10:00Z' },
    ]),
    session('d', '2026-11-26', 'active', []),
  ]));
  localStorage.setItem('workoutsmart.web.nutrition.v1', JSON.stringify({
    foods: [],
    meals: [],
    metrics: [
      { id: 'w1', weightKg: 80, recordedAt: '2026-11-23T08:00:00Z' },
      { id: 'w2', weightKg: 79.5, recordedAt: '2026-11-24T08:00:00Z' },
    ],
  }));
  localStorage.setItem('workoutsmart.web.profile-history.v1', JSON.stringify([
    { profile: { weightKg: 79 }, recordedAt: '2026-11-25T08:00:00Z' },
  ]));
}

const card = (label: string) => screen.getByText(label).previousElementSibling;
const weightRow = (label: string) => screen.getByText(label, { selector: 'span' }).nextElementSibling;

beforeEach(() => localStorage.clear());

test('summarises completed sessions, streak, adherence, weight and personal records', () => {
  seed();
  render(<WorkoutStatistics exerciseName={exerciseName} now={now} />);
  expect(screen.getByRole('heading', { name: 'Kỷ lục cá nhân' })).toBeInTheDocument();
  expect(card('Buổi đã hoàn thành')).toHaveTextContent(/^3$/);
  expect(card('Hiệp đã tập')).toHaveTextContent(/^4$/);
  expect(card('Tổng khối lượng')).toHaveTextContent(/^2\.120 kg$/);
  expect(card('Chuỗi hiện tại (tuần)')).toHaveTextContent(/^1$/);
  expect(card('Chuỗi dài nhất (tuần)')).toHaveTextContent(/^1$/);
  expect(screen.getByText('75% · 3 trên 4 buổi đã bắt đầu')).toBeInTheDocument();
  expect(weightRow('Cân nặng đầu kỳ')).toHaveTextContent('80 kg');
  expect(weightRow('Cân nặng cuối kỳ')).toHaveTextContent('79 kg');
  expect(weightRow('Chênh lệch')).toHaveTextContent('giảm 1 kg');
  const row = screen.getByRole('rowheader', { name: 'Squat' }).closest('tr')!;
  expect(within(row).getByText('120 kg × 1 lần')).toBeInTheDocument();
  expect(within(row).getByText('133,3 kg')).toBeInTheDocument();
  expect(within(row).getByText('từ 100 kg × 10 lần')).toBeInTheDocument();
  // A set without weight never becomes a record.
  expect(screen.queryByRole('rowheader', { name: 'Chống đẩy' })).not.toBeInTheDocument();
});

test('asks for a valid custom range and then narrows sessions and weight to it', () => {
  seed();
  render(<WorkoutStatistics exerciseName={exerciseName} now={now} />);
  fireEvent.change(screen.getByLabelText('Khoảng thống kê'), { target: { value: 'custom' } });
  expect(screen.getByText('Chọn ngày bắt đầu và ngày kết thúc.')).toBeInTheDocument();
  expect(screen.queryByText('Buổi đã hoàn thành')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Từ ngày thống kê'), { target: { value: '2026-11-25' } });
  fireEvent.change(screen.getByLabelText('Đến ngày thống kê'), { target: { value: '2026-11-24' } });
  expect(screen.getByRole('alert')).toHaveTextContent('Ngày bắt đầu phải trước hoặc cùng ngày kết thúc.');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Từ ngày thống kê'), { target: { value: '2026-11-23' } });
  expect(card('Buổi đã hoàn thành')).toHaveTextContent(/^2$/);
  expect(screen.getByText('100% · 2 trên 2 buổi đã bắt đầu')).toBeInTheDocument();
  expect(weightRow('Chênh lệch')).toHaveTextContent('giảm 0,5 kg');
  // The range never clips the streak, which always reads the whole history.
  expect(card('Chuỗi hiện tại (tuần)')).toHaveTextContent(/^1$/);
});

test('narrows sessions to the preset window while the streak reads the whole history', () => {
  seed();
  render(<WorkoutStatistics exerciseName={exerciseName} now={new Date('2026-12-20T12:00:00Z')} />);
  fireEvent.change(screen.getByLabelText('Khoảng thống kê'), { target: { value: '7' } });
  expect(card('Buổi đã hoàn thành')).toHaveTextContent(/^0$/);
  expect(card('Chuỗi hiện tại (tuần)')).toHaveTextContent(/^0$/);
  fireEvent.change(screen.getByLabelText('Khoảng thống kê'), { target: { value: '30' } });
  expect(card('Buổi đã hoàn thành')).toHaveTextContent(/^3$/);
  expect(card('Chuỗi dài nhất (tuần)')).toHaveTextContent(/^1$/);
});

test('shows empty messages for a new history and ignores a damaged profile history', () => {
  localStorage.setItem('workoutsmart.web.profile-history.v1', '"not an array"');
  render(<WorkoutStatistics exerciseName={exerciseName} now={now} />);
  expect(card('Buổi đã hoàn thành')).toHaveTextContent(/^0$/);
  expect(card('Tổng khối lượng')).toHaveTextContent(/^0 kg$/);
  expect(screen.getByText('Chưa có buổi tập nào bắt đầu trong khoảng này.')).toBeInTheDocument();
  expect(screen.getByText('Chưa có cân nặng nào được ghi trong khoảng này.')).toBeInTheDocument();
  expect(screen.getByText('Chưa có hiệp tập với tạ nào trong khoảng này.')).toBeInTheDocument();
});

test('shows equal start and end weight for a single recorded point', () => {
  localStorage.setItem('workoutsmart.web.profile-history.v1', JSON.stringify([
    { profile: { weightKg: 70 }, recordedAt: '2026-11-01T08:00:00Z' },
  ]));
  render(<WorkoutStatistics exerciseName={exerciseName} now={now} />);
  expect(weightRow('Cân nặng đầu kỳ')).toHaveTextContent('70 kg');
  expect(weightRow('Cân nặng cuối kỳ')).toHaveTextContent('70 kg');
  expect(weightRow('Chênh lệch')).toHaveTextContent('không đổi');
});
