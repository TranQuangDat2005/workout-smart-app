import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { listFoodReferences, upsertFoodReference } from '../../desktop/foodReferenceStore';
import FoodReferenceWorkspace from './FoodReferenceWorkspace';

beforeEach(() => localStorage.clear());

test('creates, searches, versions and archives a verified FoodReference in browser fallback', async () => {
  const user = userEvent.setup();
  render(<FoodReferenceWorkspace />);
  await act(async () => undefined);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByLabelText('Chế độ ăn')).toBeNull();
  expect(screen.queryByLabelText(/Khối lượng mỗi khẩu phần/u)).toBeNull();

  await user.type(screen.getByPlaceholderText('Ví dụ: ức gà'), 'Ức gà');
  fireEvent.change(screen.getByLabelText(/Năng lượng/u), { target: { value: '165' } });
  fireEvent.change(screen.getByLabelText(/^Đạm/u), { target: { value: '31' } });
  fireEvent.change(screen.getByLabelText(/^Carb/u), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText(/^Chất béo/u), { target: { value: '3.6' } });
  await user.click(screen.getByRole('button', { name: 'Thêm thực phẩm' }));

  expect(await screen.findByRole('heading', { name: 'Ức gà' })).toBeTruthy();
  expect(screen.getByText(/Đã xác minh · bản 1/u)).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Sửa' }));
  const name = screen.getByDisplayValue('Ức gà');
  await user.clear(name);
  await user.type(name, 'Ức gà chín');
  await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

  expect(await screen.findByRole('heading', { name: 'Ức gà chín' })).toBeTruthy();
  expect(screen.getByText(/Đã xác minh · bản 2/u)).toBeTruthy();

  await user.type(screen.getByPlaceholderText('Ví dụ: cơm trắng'), 'không có');
  await user.click(screen.getByRole('button', { name: 'Tìm' }));
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Ức gà chín' })).toBeNull());

  await user.clear(screen.getByPlaceholderText('Ví dụ: cơm trắng'));
  await user.click(screen.getByRole('button', { name: 'Tìm' }));
  await user.click(await screen.findByRole('button', { name: 'Ngừng sử dụng' }));
  await user.click(screen.getByRole('button', { name: 'Xác nhận ngừng' }));
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Ức gà chín' })).toBeNull());
});

test('preserves legacy dietary tags and conversions without showing redundant selectors', async () => {
  await upsertFoodReference({ draft: { name:'Đậu hũ',base_mg:'100000',provenance:'label',verification:'verified',kind:'single',allergen_state:'verified',allergens:[],dietary_tags:['vegetarian','vegan'],conversions:[{unit_code:'serving',mg_per_unit:'150000',verification:'verified'}],nutrition:{protein_mg:'8000',carb_mg:'2000',fat_mg:'4000',energy_mcal:'76000'} } });
  const user = userEvent.setup();
  render(<FoodReferenceWorkspace />);
  await act(async () => undefined);
  expect(screen.queryByLabelText('Chế độ ăn')).toBeNull();
  expect(screen.queryByLabelText(/Khối lượng mỗi khẩu phần/u)).toBeNull();
  await user.click(await screen.findByRole('button', { name: 'Sửa' }));
  await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  const [saved] = await listFoodReferences();
  expect(saved.dietaryTags).toEqual(['vegetarian', 'vegan']);
  expect(saved.conversions).toEqual([{unitCode:'serving',mgPerUnit:'150000',verification:'verified'}]);
});

test('shows needs-input validation instead of persisting incomplete verified nutrition', async () => {
  const user = userEvent.setup();
  render(<FoodReferenceWorkspace />);
  await act(async () => undefined);
  await user.type(screen.getByPlaceholderText('Ví dụ: ức gà'), 'Thiếu dữ liệu');
  fireEvent.change(screen.getByLabelText(/Năng lượng/u), { target: { value: '100' } });
  fireEvent.change(screen.getByLabelText(/^Đạm/u), { target: { value: '' } });
  fireEvent.change(screen.getByLabelText(/^Carb/u), { target: { value: '10' } });
  fireEvent.change(screen.getByLabelText(/^Chất béo/u), { target: { value: '2' } });
  await user.click(screen.getByRole('button', { name: 'Thêm thực phẩm' }));
  expect(screen.queryByRole('heading', { name: 'Thiếu dữ liệu' })).toBeNull();
});

test('previews a spreadsheet import and only confirms valid rows', async () => {
  const user = userEvent.setup();
  render(<FoodReferenceWorkspace />);
  await act(async () => undefined);
  const file = new File([
    'Thông tin món ăn:\nTên Món\tGram/ml\tProtein\tCarb\tFat\tCalo\nAmericano\t100\t0,0\t0,0\t0,0\t5\nBánh bao nhân thịt\t1\t16,1\t48,1\t7,9\t328\nBánh Chưng\t100\t5,0\t27,0\t3,0\t165\nBánh cuốn (không)\t100\t3,0\t16,8\t5,3\t129',
  ], 'thuc-pham.tsv', { type: 'text/tab-separated-values' });

  await user.upload(screen.getByLabelText('Chọn file thực phẩm'), file);
  expect(await screen.findByText(/3 dòng hợp lệ · 1 dòng cần sửa/u)).toBeTruthy();
  expect(screen.getByText(/khối lượng gram\/ml thật/u)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Nhập 3 dòng hợp lệ' }));

  expect(await screen.findByRole('heading', { name: 'Americano' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Bánh Chưng' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Bánh cuốn (không)' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Bánh bao nhân thịt' })).toBeNull();

  await user.upload(screen.getByLabelText('Chọn file thực phẩm'), file);
  expect(await screen.findByText(/0 dòng hợp lệ · 4 dòng cần sửa/u)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Nhập 0 dòng hợp lệ' }) as HTMLButtonElement).disabled).toBe(true);
});
