import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SyncSettings from './SyncSettings';

afterEach(() => { delete (window as Window & { __TAURI__?: unknown }).__TAURI__; jest.restoreAllMocks(); });

test('web settings explain how to open the same account on another device', () => {
  render(<SyncSettings/>);
  expect(screen.getByRole('heading',{name:'Dữ liệu trên nhiều thiết bị'})).toBeInTheDocument();
  expect(screen.getByText(/đăng nhập cùng tài khoản/i)).toBeInTheDocument();
  expect(screen.getByText(/tải lại trang đó/i)).toBeInTheDocument();
  expect(screen.queryByLabelText('Mật khẩu recovery')).not.toBeInTheDocument();
});

test('native flow uses picker, clears passphrase and can run manual sync', async () => {
  const calls: Array<{command: string; args?: unknown}> = [];
  let enabled = false;
  const response = () => ({ enabled, configured: enabled, pendingCount: enabled ? 1 : 0, pendingDependencyCount: 0, manualSyncAvailable: enabled, folderDisplayPath: enabled ? 'D:\\OneDrive\\Workout' : undefined, devices: enabled ? [{deviceId:'local-id',displayName:'Máy này',status:'active',isLocal:true},{deviceId:'remote-id',displayName:'Laptop cũ',status:'active',isLocal:false}] : [] });
  (window as Window & { __TAURI__?: unknown }).__TAURI__ = { core: { invoke: async (command: string, args?: unknown) => {
    calls.push({command, args});
    if (command === 'pick_sync_folder') return 'D:\\OneDrive\\Workout';
    if (command === 'configure_sync') enabled = true;
    return response();
  } } };
  render(<SyncSettings/>);
  await screen.findByText('Đang tắt');
  fireEvent.click(screen.getByRole('button', {name: 'Chọn thư mục…'}));
  expect(await screen.findByDisplayValue('D:\\OneDrive\\Workout')).toBeInTheDocument();
  const password = screen.getAllByLabelText('Mật khẩu recovery')[0];
  fireEvent.change(password, {target: {value: 'correct horse battery staple'}});
  fireEvent.click(screen.getByRole('button', {name: 'Bật đồng bộ'}));
  await waitFor(() => expect(password).toHaveValue(''));
  fireEvent.click(screen.getByRole('button', {name: 'Đồng bộ ngay'}));
  await waitFor(() => expect(calls.some(call => call.command === 'run_sync_now')).toBe(true));
  jest.spyOn(window, 'confirm').mockReturnValueOnce(true);
  fireEvent.click(screen.getByRole('button', {name: 'Retire thiết bị'}));
  await waitFor(() => expect(calls.some(call => call.command === 'retire_sync_device')).toBe(true));
  expect(JSON.stringify(localStorage)).not.toContain('correct horse battery staple');
});
