import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import WorkoutWorkspace from './WorkoutWorkspace';
import * as scheduleStore from '../../desktop/scheduleStore';
import { initialSchedule, localDate } from '../../domain/schedule';
import { startSession } from '../../domain/workout';

const profile = { displayName:'Đạt', goalType:'maintain' as const, timezone:'Asia/Ho_Chi_Minh' };
beforeEach(() => {
  localStorage.clear();
  const state = initialSchedule();
  state.library = [
    { id: 'push-up', name: 'Chống đẩy', muscleGroup: 'Ngực', equipment: 'Cơ thể', measureType: 'reps', source: 'seed' },
    { id: 'squat', name: 'Squat', muscleGroup: 'Chân', equipment: 'Cơ thể', measureType: 'reps', source: 'seed' },
    { id: 'pull-up', name: 'Kéo xà', muscleGroup: 'Lưng', equipment: 'Xà đơn', measureType: 'reps', source: 'seed' },
  ];
  localStorage.setItem('workoutsmart.web.schedule.v2', JSON.stringify(state));
});

test('does not persist repeatedly when campaign rollover has no transition', async () => {
  const save = jest.spyOn(scheduleStore, 'saveSchedule');
  render(<WorkoutWorkspace profile={profile} onEditProfile={jest.fn()} onProfileSaved={jest.fn()}/>);

  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });

  expect(save).not.toHaveBeenCalled();
  save.mockRestore();
});

test('keeps the active workout available when the current schedule is empty', async () => {
  const session = startSession({
    date: localDate(),
    title: 'Buổi đang tập',
    source: 'default',
    exercises: [{ exerciseId: 'push-up', sets: 2, reps: 10, restSeconds: 60 }],
  });
  localStorage.setItem('workoutsmart.web.workout-sessions.v1', JSON.stringify([session]));

  render(<WorkoutWorkspace profile={profile} onEditProfile={jest.fn()} onProfileSaved={jest.fn()}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục buổi tập' }));

  expect(screen.getByRole('heading', { name: 'Buổi đang tập' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Hoàn thành hiệp 1' }));
  await screen.findByRole('button', { name: 'Hoàn thành hiệp 2' });
  fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục buổi tập' }));
  expect(screen.getByRole('button', { name: 'Hoàn thành hiệp 2' })).toBeInTheDocument();
});

test('shows Vietnamese workspace and persists an exercise in weekly schedule', async () => {
  render(<WorkoutWorkspace profile={profile} onEditProfile={jest.fn()} onProfileSaved={jest.fn()}/>);
  expect(screen.getByText('Buổi tập hôm nay')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Lịch tập'}));
  fireEvent.click(screen.getByRole('button',{name:/^Thứ hai/}));
  fireEvent.click(screen.getByRole('button',{name:'Thêm bài tập từ kho'}));
  fireEvent.click(screen.getByText('Chống đẩy').closest('button')!);
  expect((await screen.findAllByText('Chống đẩy')).length).toBeGreaterThan(0);
  await waitFor(()=>expect(localStorage.getItem('workoutsmart.web.schedule.v2')).toContain('push-up')); 
});

test('creates, pauses and resumes an active campaign', async () => {
  render(<WorkoutWorkspace profile={profile} onEditProfile={jest.fn()} onProfileSaved={jest.fn()}/>);
  fireEvent.click(screen.getByRole('button',{name:'Lịch tập'}));
  fireEvent.change(screen.getByLabelText('Tên chiến dịch'),{target:{value:'Nền tảng'}});
  fireEvent.click(screen.getByRole('button',{name:'Thêm vào hàng đợi'}));

  fireEvent.click(await screen.findByRole('button',{name:'Tạm dừng'}));
  expect(await screen.findByText(/4 tuần · Tạm dừng/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Tiếp tục'}));
  expect(await screen.findByText(/4 tuần · Đang chạy/)).toBeInTheDocument();
});

test('reorders future queued campaigns and persists schema v2', async () => {
  render(<WorkoutWorkspace profile={profile} onEditProfile={jest.fn()} onProfileSaved={jest.fn()}/>);
  fireEvent.click(screen.getByRole('button',{name:'Lịch tập'}));
  fireEvent.change(screen.getByLabelText('Ngày bắt đầu Campaign'),{target:{value:'2099-01-01'}});
  fireEvent.change(screen.getByLabelText('Tên chiến dịch'),{target:{value:'A'}});
  fireEvent.click(screen.getByRole('button',{name:'Thêm vào hàng đợi'}));
  await screen.findByRole('button',{name:'Đưa A lên'});
  fireEvent.change(screen.getByLabelText('Tên chiến dịch'),{target:{value:'B'}});
  fireEvent.click(screen.getByRole('button',{name:'Thêm vào hàng đợi'}));
  fireEvent.click(await screen.findByRole('button',{name:'Đưa B lên'}));

  await waitFor(()=>expect(JSON.parse(localStorage.getItem('workoutsmart.web.schedule.v2')!).campaigns.find((item:{name:string})=>item.name==='B').queuePosition).toBe(1));
  const persisted=JSON.parse(localStorage.getItem('workoutsmart.web.schedule.v2')!);
  expect(persisted.schemaVersion).toBe(2);
  expect(persisted.campaigns.find((item:{name:string})=>item.name==='B').queuePosition).toBe(1);
});

test('filters the local exercise library in Vietnamese', () => {
  render(<WorkoutWorkspace profile={profile} onEditProfile={jest.fn()} onProfileSaved={jest.fn()}/>);
  fireEvent.click(screen.getByRole('button',{name:'Kho bài tập'}));
  fireEvent.change(screen.getByPlaceholderText('Tìm theo tên, nhóm cơ hoặc dụng cụ'),{target:{value:'xà đơn'}});
  expect(screen.getByText('Kéo xà')).toBeInTheDocument();
  expect(screen.queryByText('Squat')).not.toBeInTheDocument();
});

test('shows actual set details in completed workout history', () => {
  localStorage.setItem('workoutsmart.web.workout-sessions.v1', JSON.stringify([{
    id: 'completed-1',
    date: '2026-11-23',
    title: 'Buổi thân trên',
    status: 'completed',
    startedAt: '2026-11-23T01:00:00Z',
    endedAt: '2026-11-23T02:00:00Z',
    snapshot: [{ exerciseId: 'push-up', sets: 1, reps: 10, restSeconds: 60 }],
    sets: [{
      exerciseId: 'push-up', setNumber: 1, reps: 12, weightKg: 5, rpe: 8, rir: 2, painScore: 1, completedAt: '2026-11-23T01:10:00Z',
    }],
  }]));
  render(<WorkoutWorkspace profile={profile} onEditProfile={jest.fn()} onProfileSaved={jest.fn()}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử' }));
  expect(screen.getByText((_, element) => (
    element?.tagName === 'LI'
    && element.textContent?.replace(/\s+/g, ' ').includes('Chống đẩy · hiệp 1: 12 lần · 5 kg · RPE 8 · RIR 2 · đau 1') === true
  ))).toBeInTheDocument();
});

test('distinguishes a substituted exercise in completed history', () => {
  localStorage.setItem('workoutsmart.web.workout-sessions.v1', JSON.stringify([{
    id: 'substituted-1', date: '2026-11-23', title: 'Buổi thay bài', status: 'completed',
    startedAt: '2026-11-23T01:00:00Z', endedAt: '2026-11-23T02:00:00Z',
    snapshot: [{ exerciseId: 'push-up', sets: 1, reps: 10, restSeconds: 60 }],
    substitutions: [{
      originalExerciseId: 'push-up',
      replacement: { exerciseId: 'squat', sets: 1, reps: 10, restSeconds: 60 },
      changedAt: '2026-11-23T01:01:00Z',
    }],
    sets: [{ exerciseId: 'squat', setNumber: 1, reps: 10, weightKg: 20, completedAt: '2026-11-23T01:10:00Z' }],
  }]));
  render(<WorkoutWorkspace profile={profile} onEditProfile={jest.fn()} onProfileSaved={jest.fn()}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử' }));
  expect(screen.getByText((_, element) => (
    element?.tagName === 'LI'
    && element.textContent?.includes('Squat (thay cho Chống đẩy)') === true
  ))).toBeInTheDocument();
});

test('shows workout statistics for completed sessions from the training navigation', () => {
  localStorage.setItem('workoutsmart.web.workout-sessions.v1', JSON.stringify([{
    id: 'stats-1', date: '2026-11-23', title: 'Buổi có kỷ lục', status: 'completed',
    startedAt: '2026-11-23T01:00:00Z', endedAt: '2026-11-23T02:00:00Z',
    snapshot: [{ exerciseId: 'squat', sets: 1, reps: 10, restSeconds: 60 }],
    sets: [{ exerciseId: 'squat', setNumber: 1, reps: 10, weightKg: 20, completedAt: '2026-11-23T01:10:00Z' }],
  }]));
  render(<WorkoutWorkspace profile={profile} onEditProfile={jest.fn()} onProfileSaved={jest.fn()}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Thống kê tập' }));
  expect(screen.getByRole('heading', { name: 'Thống kê tập luyện' })).toBeInTheDocument();
  expect(screen.getByText('200 kg')).toBeInTheDocument();
  expect(screen.getByRole('rowheader', { name: 'Squat' })).toBeInTheDocument();
});
