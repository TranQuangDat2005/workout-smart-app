import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import StatisticsWorkspace from './StatisticsWorkspace';

beforeEach(() => {
  localStorage.clear();
});

const legacyMeals = [{
  id: 'm1', date: '2026-11-23', mealNumber: 1, createdAt: 'a', status: 'eaten',
  nutritionSnapshot: { calories: 100, protein: 2, carbs: 20, fat: 1 },
  entries: [{ foodId: 'custom-rice', grams: 100 }],
}, {
  id: 'm2', date: '2026-11-23', mealNumber: 2, createdAt: 'b',
  entries: [{ foodId: 'custom-rice', grams: 50 }],
}];

function loadLegacyFixture() {
  localStorage.setItem('workoutsmart.web.nutrition.v1', JSON.stringify({
    foods: [{ id: 'custom-rice', name: 'Cơm', calories: 100, protein: 2, carbs: 20, fat: 1 }],
    meals: [...legacyMeals,
      { ...legacyMeals[0], id: 'plan', date: '2026-11-22', status: 'planned' },
      { ...legacyMeals[0], id: 'previous', date: '2026-11-21' },
    ],
    metrics: [{ id: 'w1', weightKg: 80, recordedAt: '2026-11-23T08:00:00Z' }],
  }));
}

test('shows inclusive nutrition history, preserves legacy meals, and omits exercise or weight metrics', async () => {
  loadLegacyFixture();
  localStorage.setItem('workoutsmart.web.workout-sessions.v1', JSON.stringify([{
    id: 'session-1', date: '2026-11-23', title: 'Tập chân', status: 'completed',
    startedAt: '2026-11-23T01:00:00Z', endedAt: '2026-11-23T02:00:00Z',
    snapshot: [{ exerciseId: 'squat', sets: 1, reps: 5, restSeconds: 60 }],
    sets: [{ exerciseId: 'squat', setNumber: 1, reps: 5, weightKg: 100, completedAt: '2026-11-23T01:10:00Z' }],
  }]));
  render(<StatisticsWorkspace />);
  fireEvent.change(screen.getByLabelText('Khoảng thống kê'), { target: { value: 'custom' } });
  expect(screen.getByText('Chọn ngày bắt đầu và ngày kết thúc.')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Từ ngày thống kê'), { target: { value: '2026-11-23' } });
  fireEvent.change(screen.getByLabelText('Đến ngày thống kê'), { target: { value: '2026-11-22' } });
  expect(screen.getByRole('alert')).toHaveTextContent('Ngày bắt đầu phải trước hoặc cùng ngày kết thúc.');
  fireEvent.change(screen.getByLabelText('Đến ngày thống kê'), { target: { value: '2026-11-23' } });

  const history = await screen.findByRole('list', { name: 'Dinh dưỡng theo ngày' });
  expect(history).toHaveTextContent('2026-11-23');
  expect(history).toHaveTextContent('150 kcal');
  expect(history).not.toHaveTextContent('2026-11-21');
  expect(screen.getByText('Đạm đã ăn').previousSibling).toHaveTextContent('3 g');
  expect(screen.queryByText('Cân nặng đầu kỳ')).not.toBeInTheDocument();
  expect(screen.queryByText('Buổi đã hoàn thành')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Kỷ lục cá nhân' })).not.toBeInTheDocument();
});

test('prefers the current record on shared dates and includes consumed zero-energy items', async () => {
  loadLegacyFixture();
  const currentDate = '2026-11-23';
  const zeroDate = '2026-11-24';
  const reversedDate = '2026-11-25';
  const plans = Object.fromEntries([currentDate, zeroDate, reversedDate].map((date) => [date, {
    meals: [{ state: 'Planned', components: [{
      componentId: 'component', energyMcal: date === zeroDate ? '0' : '225000',
      plannedMg: '100000', proteinMg: '0', carbMg: '0', fatMg: '0',
    }] }],
  }]));
  const component = { plannedComponentId: 'component', actualMg: '100000' };
  localStorage.setItem('workoutsmart.web.feature025.meals.v1', JSON.stringify({
    plans, targets: [], streams: {
      one: { date: currentDate, component },
      two: { date: zeroDate, component },
      undone: { date: reversedDate, reversed: true },
    },
  }));

  render(<StatisticsWorkspace />);
  const history = await screen.findByRole('list', { name: 'Dinh dưỡng theo ngày' });
  expect(history).toHaveTextContent('2026-11-23');
  expect(history).toHaveTextContent('225 kcal');
  expect(history).toHaveTextContent('2026-11-24');
  expect(history).not.toHaveTextContent('2026-11-25');
  expect(history).not.toHaveTextContent('2026-11-22');
  expect(screen.getByText('Năng lượng đã ăn').previousSibling).toHaveTextContent('325 kcal');
});

test('shows an error if history cannot load', async () => {
  localStorage.setItem('workoutsmart.web.feature025.meals.v1', '{}');
  render(<StatisticsWorkspace />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được lịch sử dinh dưỡng.');
});

test('shows the empty state for a preset with no recorded meals', async () => {
  render(<StatisticsWorkspace />);
  fireEvent.change(screen.getByLabelText('Khoảng thống kê'), { target: { value: '7' } });
  expect(await screen.findByText('Chưa có bữa ăn nào được ghi nhận trong khoảng này.')).toBeInTheDocument();
});
