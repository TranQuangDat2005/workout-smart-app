import { renderHook } from '@testing-library/react';
import { useChatViewport } from './useChatViewport';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { initialSchedule } from './domain/schedule';
import { startSession } from './domain/workout';
import TrainingWeeks from './features/workspace/TrainingWeeks';
import MuscleMap from './features/exercise/MuscleMap';
import WorkoutSessionView from './features/workout/WorkoutSessionView';
import { WeightTrend } from './features/workout/WeightTrend';
import PaceArt from './components/PaceArt';

const bench = { exerciseId: 'bench', sets: 2, reps: 10, restSeconds: 60 };
const timed = { exerciseId: 'plank', sets: 1, durationSeconds: 30, restSeconds: 20 };
const initial = () =>
  startSession({ date: '2026-12-29', title: 'Tập', exercises: [bench, timed], source: 'default' });

test('Shared plan crosses New Year, respects an exception and does not modify the week', () => {
  const state = initialSchedule();
  state.library = [
    { id: 'bench', name: 'Đẩy ngực', equipment: 'Tạ', muscleGroup: 'Ngực', measureType: 'reps' },
  ];
  state.defaultWeek.days.find((d) => d.weekday === 2)!.exercises = [bench];
  state.exceptions = [{ date: '2026-12-29', title: 'Nghỉ', exercises: [] }];
  const before = JSON.stringify(state);
  const { container } = render(
    <>
      <TrainingWeeks state={state} today="2026-12-29" />
      <PaceArt />
    </>,
  );
  expect(container.querySelectorAll('details')).toHaveLength(4);
  expect(screen.getByText('28/12 – 24/01')).toBeInTheDocument();
  expect(screen.getAllByText('Đẩy ngực')).toHaveLength(3);
  expect(screen.getByText('0 buổi')).toBeInTheDocument();
  expect(container.querySelectorAll('.pace-art')).toHaveLength(2);
  expect(JSON.stringify(state)).toBe(before);
});

test('muscle zones preserve the exact group name, custom labels and reset', () => {
  const change = jest.fn();
  const { container } = render(
    <MuscleMap
      groups={['Cơ ngực', 'Vai', 'Tập nhẹ', 'Bắp chân', 'Đùi']}
      selected="Vai"
      onSelect={change}
    />,
  );
  const map = within(container.querySelector('.muscles') as HTMLElement);
  expect(map.getByText('Lưng').closest('button')).toBeDisabled();
  for (const [label, value] of [
    ['Ngực', 'Cơ ngực'],
    ['Bắp chân', 'Bắp chân'],
    ['Vai', ''],
  ]) {
    fireEvent.click(map.getByText(label));
    expect(change).toHaveBeenLastCalledWith(value);
  }
  fireEvent.click(screen.getByText('Tập nhẹ'));
  expect(change).toHaveBeenLastCalledWith('Tập nhẹ');
  fireEvent.click(screen.getByText('Tất cả'));
  expect(change).toHaveBeenLastCalledWith('');
});

test('load trend shows actual maxima and handles both missing and flat history', () => {
  const { rerender } = render(<WeightTrend sessions={[]} id="bench" />);
  expect(screen.getByText('Chưa có buổi trước')).toBeInTheDocument();
  const sessions = [5, 6, 8].map((weightKg) => ({
    ...initial(),
    sets: [
      {
        exerciseId: 'bench',
        weightKg,
        reps: 10,
        completedAt: '2026-12-29T08:00:00Z',
        setNumber: 1,
      },
    ],
  }));
  rerender(<WeightTrend sessions={sessions} id="bench" />);
  expect(screen.getByRole('img')).toHaveAccessibleName(/5, 6, 8/);
  rerender(<WeightTrend sessions={[sessions[0], sessions[0]]} id="bench" />);
  expect(screen.getByText('5 kg')).toBeInTheDocument();
  rerender(<WeightTrend sessions={sessions} id="plank" />);
  expect(screen.queryByRole('img')).toBeNull();
});

test('adjustments are drafts until the user saves a set', async () => {
  localStorage.clear();
  render(
    <WorkoutSessionView initial={initial()} library={[]} onBack={jest.fn()} onFinish={jest.fn()} />,
  );
  const tap = (name: string) => fireEvent.click(screen.getAllByRole('button', { name })[0]);
  tap('Tăng 1 lần');
  tap('Tăng 0.5 kg');
  tap('Giảm 5 giây');
  expect(screen.getByLabelText('Thời lượng thực tế (giây)')).toHaveValue(25);
  expect(screen.getByRole('progressbar')).toHaveAttribute('value', '0');
  tap('Hoàn thành hiệp 1');
  expect(await screen.findByText(/Nghỉ còn/)).toBeInTheDocument();
  expect(screen.getByRole('progressbar')).toHaveAttribute('value', '1');
  expect(localStorage.getItem('workoutsmart.web.workout-sessions.v1')).toContain('"weightKg":0.5');
  expect(localStorage.getItem('workoutsmart.web.workout-sessions.v1')).toContain('"reps":11');
});

test('chat tracks the keyboard viewport only when open and releases listeners', () => {
  const prior = Object.getOwnPropertyDescriptor(window, 'visualViewport');
  const viewport = Object.assign(new EventTarget(), { height: 780, offsetTop: 0 });
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  try {
    const style = document.documentElement.style;
    const hook = renderHook((open: boolean) => useChatViewport(open), { initialProps: false });
    expect(style.getPropertyValue('--chat-height')).toBe('');
    hook.rerender(true);
    expect(style.getPropertyValue('--chat-height')).toBe('780px');
    viewport.height = 410;
    viewport.offsetTop = 30;
    viewport.dispatchEvent(new Event('resize'));
    expect(style.getPropertyValue('--chat-height')).toBe('410px');
    expect(style.getPropertyValue('--chat-top')).toBe('30px');
    hook.unmount();
    viewport.dispatchEvent(new Event('scroll'));
    expect(style.getPropertyValue('--chat-height')).toBe('');
    expect(style.getPropertyValue('--chat-top')).toBe('');
  } finally {
    if (prior) Object.defineProperty(window, 'visualViewport', prior);
    else Reflect.deleteProperty(window, 'visualViewport');
  }
});
