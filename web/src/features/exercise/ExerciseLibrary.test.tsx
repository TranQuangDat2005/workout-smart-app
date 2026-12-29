import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { initialSchedule, ScheduleState } from '../../domain/schedule';
import ExerciseLibrary from './ExerciseLibrary';

function Harness(){const [state,setState]=useState<ScheduleState>(initialSchedule);return <ExerciseLibrary state={state} onChange={async next=>setState(next)}/>}
afterEach(()=>{delete (window as Window&{__TAURI__?:unknown}).__TAURI__});

test('creates edits filters and archives a custom exercise',async()=>{
  render(<Harness/>);
  fireEvent.click(screen.getByText('Tạo bài tập tùy chỉnh'));
  fireEvent.change(screen.getByLabelText('Tên bài tập'),{target:{value:'Hip thrust'}});
  fireEvent.change(screen.getByLabelText('Nhóm cơ',{selector:'input'}),{target:{value:'Mông'}});
  fireEvent.change(screen.getByLabelText('Dụng cụ',{selector:'input'}),{target:{value:'Tạ đòn'}});
  fireEvent.click(screen.getByRole('button',{name:'Tạo bài tập'}));
  expect(await screen.findByRole('heading',{name:'Hip thrust'})).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button',{name:'Sửa Hip thrust'}));
  fireEvent.change(screen.getByLabelText('Tên bài tập'),{target:{value:'Hip thrust đòn'}});
  fireEvent.click(screen.getByRole('button',{name:'Lưu bài tập'}));
  expect(await screen.findByRole('heading',{name:'Hip thrust đòn'})).toBeInTheDocument();

  fireEvent.change(screen.getByPlaceholderText(/Tìm theo tên/),{target:{value:'hip'}});
  expect(screen.getByRole('heading',{name:'Hip thrust đòn'})).toBeInTheDocument();
  expect(screen.queryByRole('heading',{name:'Chống đẩy'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Xóa khỏi kho Hip thrust đòn'}));
  await waitFor(()=>expect(screen.queryByRole('heading',{name:'Hip thrust đòn'})).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('button',{name:'Hoàn tác'}));
  expect(await screen.findByRole('heading',{name:'Hip thrust đòn'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Xóa khỏi kho Hip thrust đòn'}));
  fireEvent.click(await screen.findByRole('button',{name:'Đã xóa (1)'}));
  fireEvent.click(screen.getByRole('button',{name:'Khôi phục Hip thrust đòn'}));
  expect(await screen.findByRole('button',{name:'Sửa Hip thrust đòn'})).toBeInTheDocument();
});

test('new library starts empty and has no legacy seed actions',()=>{
  render(<Harness/>);
  expect(screen.queryByRole('heading',{name:'Chống đẩy'})).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Sửa Chống đẩy'})).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Xóa khỏi kho Chống đẩy'})).not.toBeInTheDocument();
});

test('desktop media picker attaches only the managed media id',async()=>{
  const calls:string[]=[];(window as Window&{__TAURI__?:unknown}).__TAURI__={core:{invoke:async(command:string)=>{calls.push(command);return {id:`media-${'a'.repeat(64)}`,mimeType:'image/png',byteSize:10}}}};
  render(<Harness/>);
  fireEvent.click(screen.getByText('Tạo bài tập tùy chỉnh'));
  fireEvent.change(screen.getByLabelText('Tên bài tập'),{target:{value:'Bài có media'}});
  fireEvent.change(screen.getByLabelText('Nhóm cơ',{selector:'input'}),{target:{value:'Vai'}});
  fireEvent.change(screen.getByLabelText('Dụng cụ',{selector:'input'}),{target:{value:'Dây'}});
  fireEvent.click(screen.getByRole('button',{name:'Tạo bài tập'}));
  fireEvent.click(await screen.findByRole('button',{name:'Chọn media Bài có media'}));
  await screen.findByText(/Có media/);
  expect(calls).toEqual(['pick_and_import_exercise_media']);
  expect(JSON.stringify(localStorage)).not.toContain('C:\\');
});
