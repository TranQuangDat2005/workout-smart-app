import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { getProfile, saveProfile } from './desktop/profile';

jest.mock('./desktop/profile', () => ({
  getProfile: jest.fn(),
  saveProfile: jest.fn(),
}));

jest.mock('./features/workspace/WorkoutWorkspace', () => ({
  __esModule: true,
  default: ({
    profile,
    onEditProfile,
  }: {
    profile: { displayName: string };
    onEditProfile: () => void;
  }) => (
    <div>
      Trang chủ của {profile.displayName}
      <button onClick={onEditProfile}>Sửa hồ sơ</button>
    </div>
  ),
}));

const getProfileMock = getProfile as jest.MockedFunction<typeof getProfile>;
const saveProfileMock = saveProfile as jest.MockedFunction<typeof saveProfile>;

const measurements = {
  age: 30,
  sex: 'male' as const,
  heightCm: 170,
  weightKg: 68.5,
  activityLevel: 'moderate' as const,
};
function fillMetrics() {
  for (const [label, value] of [
    ['Mục tiêu chính', 'maintain'],
    ['Tuổi', '30'],
    ['Giới tính sinh học', 'male'],
    ['Chiều cao (cm)', '170'],
    ['Cân nặng (kg)', '68,5'],
    ['Mức vận động', 'moderate'],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}
beforeEach(() => {
  jest.clearAllMocks();
});

test('shows first-run onboarding when no local profile exists', async () => {
  getProfileMock.mockResolvedValue(null);

  render(<App />);

  expect(
    await screen.findByRole('heading', { name: 'Thiết lập hồ sơ cá nhân' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Bắt đầu' })).toBeEnabled();
});

test('saves onboarding and opens the local workspace', async () => {
  getProfileMock.mockResolvedValue(null);
  saveProfileMock.mockImplementation(async (input) => ({
    ...input,
    displayName: input.displayName.trim(),
  }));
  render(<App />);

  fireEvent.change(await screen.findByLabelText('Tên hiển thị'), { target: { value: '  Đạt  ' } });
  fillMetrics();
  fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }));
  expect(saveProfileMock).toHaveBeenCalledWith(expect.objectContaining(measurements));

  expect(await screen.findByText('Trang chủ của Đạt')).toBeInTheDocument();
  expect(saveProfileMock).toHaveBeenCalledTimes(1);
});

test('reopens and edits an existing local profile', async () => {
  const existing = {
    ...measurements,
    displayName: 'Đạt',
    goalType: 'maintain' as const,
    timezone: 'Asia/Ho_Chi_Minh',
  };
  getProfileMock.mockResolvedValue(existing);
  saveProfileMock.mockImplementation(async (input) => input);
  render(<App />);

  expect(await screen.findByText('Trang chủ của Đạt')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Sửa hồ sơ' }));
  fireEvent.change(screen.getByLabelText('Tên hiển thị'), { target: { value: 'Đạt mới' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

  expect(await screen.findByText('Trang chủ của Đạt mới')).toBeInTheDocument();
  expect(saveProfileMock).toHaveBeenCalledTimes(1);
});

test('shows a recoverable load error and retries persistence setup', async () => {
  getProfileMock
    .mockRejectedValueOnce(new Error('Không thể mở dữ liệu local'))
    .mockResolvedValueOnce(null);
  render(<App />);

  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể mở dữ liệu local');
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

  await waitFor(() => expect(getProfileMock).toHaveBeenCalledTimes(2));
  expect(
    await screen.findByRole('heading', { name: 'Thiết lập hồ sơ cá nhân' }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('requires missing measurements on an old account, with no cancel shortcut', async () => {
  getProfileMock.mockResolvedValue({
    ...measurements,
    displayName: 'An',
    weightKg: undefined,
    goalType: 'maintain',
    timezone: 'Asia/Ho_Chi_Minh',
  });
  render(<App />);
  expect(await screen.findByLabelText('Tên hiển thị')).toHaveValue('An');
  expect(screen.getByLabelText('Tuổi')).toHaveValue('30');
  expect(screen.queryByText('Hủy')).toBeNull();
  fireEvent.click(screen.getByText('Bắt đầu'));
  expect(screen.getByLabelText('Cân nặng (kg)')).toHaveFocus();
  expect(screen.getByLabelText('Cân nặng (kg)')).toHaveAttribute('aria-invalid', 'true');
  expect(saveProfileMock).not.toHaveBeenCalled();
});
test('blocks empty and malformed fields before saving', async () => {
  getProfileMock.mockResolvedValue(null);
  render(<App />);
  fireEvent.click(await screen.findByText('Bắt đầu'));
  expect(screen.getByRole('alert')).toHaveTextContent('7 trường');
  fillMetrics();
  fireEvent.change(screen.getByLabelText('Tên hiển thị'), { target: { value: 'Đạt' } });
  for (const value of ['0', '500.1', '5e1', '68.56', ' ']) {
    fireEvent.change(screen.getByLabelText('Cân nặng (kg)'), { target: { value } });
    fireEvent.click(screen.getByText('Bắt đầu'));
    expect(screen.getByLabelText('Cân nặng (kg)')).toHaveAttribute('aria-invalid', 'true');
  }
  expect(saveProfileMock).not.toHaveBeenCalled();
});
