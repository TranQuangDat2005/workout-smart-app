import { fireEvent,render,screen } from '@testing-library/react';
import AccountApp from './AccountApp';
import {request,attachAccount} from './storage';

jest.mock('../App',()=>()=> <p>Workspace</p>);
jest.mock('./storage',()=>({request:jest.fn(),attachAccount:jest.fn()}));
const api = request as jest.Mock;
beforeEach(()=>jest.clearAllMocks());

test('requires a session and displays registration and sign-in errors',async()=>{
  api.mockRejectedValueOnce(Object.assign(new Error(),{status:401}));
  render(<AccountApp/>);
  fireEvent.click(await screen.findByRole('button',{name:'Tạo tài khoản'}));
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'a@example.test'}});
  fireEvent.change(screen.getByLabelText('Mật khẩu'),{target:{value:'long test password'}});
  api.mockRejectedValueOnce(new Error('Email đã dùng'));
  fireEvent.click(screen.getByRole('button',{name:'Đăng ký'}));
  expect((await screen.findByRole('alert')).textContent).toEqual('Email đã dùng');
  expect(api).toHaveBeenCalledWith('register',{email:'a@example.test',password:'long test password'});
  fireEvent.click(screen.getByRole('button',{name:'Đã có tài khoản'}));
  expect(screen.getByRole('heading',{name:'Đăng nhập'})).toBeTruthy();
});
test('mounts only the authenticated workspace and sends logout for that session',async()=>{
  const state = {email:'owner@example.test',version:1,documents:{}};
  api.mockResolvedValueOnce(state);
  render(<AccountApp/>);
  await screen.findByText('Workspace');
  expect(attachAccount).toHaveBeenCalledWith(state);
  api.mockRejectedValueOnce(new Error('Thử lại'));
  const dialog=screen.getByRole('dialog',{hidden:true}) as HTMLDialogElement;
  dialog.showModal=()=>dialog.setAttribute('open','');
  dialog.close=()=>dialog.removeAttribute('open');
  fireEvent.click(screen.getByRole('button',{name:'Mở menu tài khoản'}));
  fireEvent.click(screen.getByRole('button',{name:'Đăng xuất'}));
  expect((await screen.findByRole('alert')).textContent).toEqual('Thử lại');
  expect(api).toHaveBeenCalledWith('logout',{email:state.email});
});
test('keeps data hidden when the server is unavailable',async()=>{
  api.mockRejectedValueOnce(new Error('offline'));
  render(<AccountApp/>);
  await screen.findByRole('button',{name:'Thử lại kết nối'});
  expect(screen.queryByText('Workspace')).toBeNull();
});
