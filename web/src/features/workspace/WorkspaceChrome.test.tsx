import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkspaceChrome from './WorkspaceChrome';

const renderChrome = (overrides: Partial<React.ComponentProps<typeof WorkspaceChrome>> = {}) => {
  const props: React.ComponentProps<typeof WorkspaceChrome> = {
    view: 'home', profileName: 'Trần Quang Đạt', assistantOpen: false,
    onViewChange: jest.fn(), onToggleAssistant: jest.fn(), onEditProfile: jest.fn(),
    assistant: <aside>AI panel</aside>, children: <p>Nội dung</p>, ...overrides,
  };
  return { ...render(<WorkspaceChrome {...props}/>), props };
};

test('groups navigation and exposes active page without relying on color', () => {
  renderChrome();
  expect(screen.getByRole('navigation', { name: 'Điều hướng chính' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Hôm nay' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByText('Luyện tập')).toBeInTheDocument();
  expect(screen.getByText('Dinh dưỡng')).toBeInTheDocument();
});

test('changes workspace and keeps customer navigation names', () => {
  const { props } = renderChrome();
  fireEvent.click(screen.getByRole('button', { name: 'Lịch tập' }));
  expect(props.onViewChange).toHaveBeenCalledWith('schedule');
  expect(screen.getByRole('button', { name: 'Kho thực phẩm' })).toBeInTheDocument();
});

test('opens workout statistics from the training group', () => {
  const { props } = renderChrome();
  fireEvent.click(screen.getByRole('button', { name: 'Thống kê tập' }));
  expect(props.onViewChange).toHaveBeenCalledWith('workout-stats');
});

test('opens mobile navigation and closes it with Escape', () => {
  renderChrome();
  const menu = screen.getByRole('button', { name: 'Mở điều hướng' });
  fireEvent.click(menu);
  expect(menu).toHaveAttribute('aria-expanded', 'true');
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(menu).toHaveAttribute('aria-expanded', 'false');
});

test('opens assistant and edits the local profile', () => {
  const { props } = renderChrome();
  fireEvent.click(screen.getByRole('button', { name: /^Trợ lý AI/ }));
  fireEvent.click(screen.getByRole('button', { name: /Sửa hồ sơ/ }));
  expect(props.onToggleAssistant).toHaveBeenCalledTimes(1);
  expect(props.onEditProfile).toHaveBeenCalledTimes(1);
});

