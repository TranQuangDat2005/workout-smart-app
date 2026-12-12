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
  default: ({ profile, onEditProfile }: { profile: { displayName: string }; onEditProfile: () => void }) => (
    <div>
      Trang chủ của {profile.displayName}
      <button onClick={onEditProfile}>Sửa hồ sơ</button>
    </div>
  ),
}));

const getProfileMock = getProfile as jest.MockedFunction<typeof getProfile>;
const saveProfileMock = saveProfile as jest.MockedFunction<typeof saveProfile>;

beforeEach(() => {
  jest.clearAllMocks();
});

test('shows first-run onboarding when no local profile exists', async () => {
  getProfileMock.mockResolvedValue(null);

  render(<App />);

  expect(await screen.findByRole('heading', { name: 'Thiết lập hồ sơ cá nhân' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Bắt đầu' })).toBeEnabled();
});

test('saves onboarding and opens the local workspace', async () => {
  getProfileMock.mockResolvedValue(null);
  saveProfileMock.mockImplementation(async input => ({ ...input, displayName: input.displayName.trim() }));
  render(<App />);

  fireEvent.change(await screen.findByLabelText('Tên hiển thị'), { target: { value: '  Đạt  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }));

  expect(await screen.findByText('Trang chủ của Đạt')).toBeInTheDocument();
  expect(saveProfileMock).toHaveBeenCalledTimes(1);
});

test('reopens and edits an existing local profile', async () => {
  const existing = { displayName: 'Đạt', goalType: 'maintain' as const, timezone: 'Asia/Ho_Chi_Minh' };
  getProfileMock.mockResolvedValue(existing);
  saveProfileMock.mockImplementation(async input => input);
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
  expect(await screen.findByRole('heading', { name: 'Thiết lập hồ sơ cá nhân' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
