import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ExercisePickerModal from './ExercisePickerModal';
import { initialSchedule } from '../../domain/schedule';

test('searches the library and creates a new exercise in the same flow', async () => {
  const state = initialSchedule();
  state.library = [{ id: 'pull-up', name: 'Kéo xà', muscleGroup: 'Lưng', equipment: 'Xà đơn', measureType: 'reps', source: 'seed' }];
  const onSelect = jest.fn().mockResolvedValue(undefined);
  const onCreateAndSelect = jest.fn().mockResolvedValue(undefined);
  render(<ExercisePickerModal open dayTitle="Thứ hai" state={state} onClose={jest.fn()} onSelect={onSelect} onCreateAndSelect={onCreateAndSelect} />);

  fireEvent.change(screen.getByRole('textbox', { name: 'Tìm bài tập' }), { target: { value: 'xà đơn' } });
  expect(screen.getByText('Kéo xà')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Kéo xà').closest('button')!);
  expect(onSelect).toHaveBeenCalledWith('pull-up');

  const create=screen.getByRole('button', { name: 'Tạo bài tập mới' });
  expect(create).toBeDisabled();
  await waitFor(()=>expect(create).toBeEnabled());
  fireEvent.click(create);
  expect(screen.getByLabelText('Tên bài tập')).toHaveValue('xà đơn');
  fireEvent.change(screen.getByLabelText('Tên bài tập'), { target: { value: 'Đẩy cáp đứng' } });
  fireEvent.change(screen.getByLabelText('Nhóm cơ'), { target: { value: 'Ngực' } });
  fireEvent.change(screen.getByLabelText('Dụng cụ'), { target: { value: 'Máy kéo cáp' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu và thêm vào lịch' }));
  await waitFor(() => expect(onCreateAndSelect).toHaveBeenCalledTimes(1));
  expect(onCreateAndSelect.mock.calls[0][0].library.some((item: { name: string }) => item.name === 'Đẩy cáp đứng')).toBe(true);
});

test('keeps the library open when adding an exercise fails', async () => {
  const state = initialSchedule();
  const exercise = { id: 'pull-up', name: 'Kéo xà', muscleGroup: 'Lưng', equipment: 'Xà đơn', measureType: 'reps', source: 'seed' } as const;
  state.library = [exercise];
  const onClose = jest.fn();
  render(<ExercisePickerModal open dayTitle="Thứ hai" state={state} onClose={onClose}
    onSelect={jest.fn().mockRejectedValue(new Error('Lịch đã đổi. Vui lòng tải lại.'))}
    onCreateAndSelect={jest.fn()}/>);
  fireEvent.click(screen.getByText(exercise.name).closest('button')!);
  expect(await screen.findByRole('alert')).toHaveTextContent('Lịch đã đổi');
  expect(screen.getByRole('dialog')).toBeVisible();
  expect(onClose).not.toHaveBeenCalled();
});
