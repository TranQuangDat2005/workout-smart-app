import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'node:util';
import { fireEvent, render, screen } from '@testing-library/react';
import ExerciseCsvImport from './ExerciseCsvImport';
import { initialSchedule } from '../../domain/schedule';

const header = 'Tên bài tập;Nhóm cơ;Dụng cụ;Kiểu đo';
const originalDecoder = globalThis.TextDecoder;
beforeEach(()=>{
  Object.defineProperty(globalThis,'TextDecoder',{configurable:true,value:TextDecoder});
});
afterEach(()=>{
  Object.defineProperty(globalThis,'TextDecoder',{configurable:true,value:originalDecoder});
});

function chooseFile(name: string, bytes: Uint8Array) {
  const file = new File([bytes.slice().buffer],name);
  Object.defineProperty(file,'arrayBuffer',{value:async()=>bytes.slice().buffer});
  fireEvent.change(screen.getByLabelText('Chọn tệp CSV bài tập'),{target:{files:[file]}});
}

test('confirmation imports valid rows once and cancellation discards a preview',async()=>{
  const onChange = jest.fn().mockRejectedValueOnce(new Error('Chưa lưu được')).mockResolvedValue(undefined);
  render(<ExerciseCsvImport state={initialSchedule()} onChange={onChange}/>);
  fireEvent.click(screen.getByText('Nhập bài tập từ CSV'));
  const bytes = new TextEncoder().encode(header+'\nKéo dây;Lưng;Dây;Số lần\nKhác;Lưng;Dây;sai');
  chooseFile('exercise.csv',bytes);
  fireEvent.click(await screen.findByRole('button',{name:'Hủy xem trước'}));
  expect(onChange).not.toHaveBeenCalled();
  chooseFile('exercise.csv',bytes);
  fireEvent.click(await screen.findByRole('button',{name:'Nhập 1 bài tập'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Chưa lưu được');
  fireEvent.click(screen.getByRole('button',{name:'Nhập 1 bài tập'}));
  expect(await screen.findByRole('status')).toHaveTextContent('Đã nhập 1 bài tập. Đã bỏ qua 1 dòng.');
  expect(onChange).toHaveBeenCalledTimes(2);
  expect(onChange.mock.calls[1][0].library).toHaveLength(1);
});

test('reports invalid files and disables confirmation when all rows fail',async()=>{
  render(<ExerciseCsvImport state={initialSchedule()} onChange={jest.fn()}/>);
  fireEvent.click(screen.getByText('Nhập bài tập từ CSV'));
  chooseFile('exercise.txt',new Uint8Array());
  expect(await screen.findByRole('alert')).toHaveTextContent('đuôi .csv');
  chooseFile('exercise.csv',Uint8Array.of(255));
  expect(await screen.findByRole('alert')).toHaveTextContent('CSV UTF-8');
  chooseFile('exercise.csv',new TextEncoder().encode(header+'\nSai;Ngực;Tạ;kg'));
  expect(await screen.findByRole('button',{name:'Nhập 0 bài tập'})).toBeDisabled();
});
