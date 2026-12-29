import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { upsertFoodReference } from '../../desktop/foodReferenceStore';
import { getDaily025, setMealState025 } from '../../desktop/meal025';
import { adjustPantry025, listPantry025 } from '../../desktop/pantry025';
import { getProfile, type ProfileInput } from '../../desktop/profile';
import DailyMealWorkspace from './DailyMealWorkspace';

const profile: ProfileInput = { displayName:'Đạt',age:30,sex:'male',heightCm:170,weightKg:70,activityLevel:'moderate',goalType:'maintain',calorieStrategy:'custom',customCalorieAdjustment:0,timezone:'Asia/Ho_Chi_Minh' };

beforeEach(() => localStorage.clear());

async function seedFood(name: string) {
  return upsertFoodReference({ draft: { name,base_mg:'100000',provenance:'label',verification:'verified',kind:'single',allergen_state:'verified',allergens:[],dietary_tags:['vegetarian','vegan'],conversions:[{unit_code:'serving',mg_per_unit:'100000',verification:'verified'}],nutrition:{protein_mg:'2700',carb_mg:'28000',fat_mg:'300',energy_mcal:'130000'} } });
}

async function seed() {
  const food = await seedFood('Gạo');
  const operationId=crypto.randomUUID();
  await adjustPantry025({foodId:food.foodId,deltaMg:'500000',operationId,idempotencyKey:`seed:${operationId}`,payloadVersion:1});
}

test('runs daily target, usage toggle, quantity re-entry and period navigation flow', async () => {
  await seed(); const user=userEvent.setup(); const { container } = render(<DailyMealWorkspace profile={profile}/>); await act(async()=>undefined);
  expect(container.firstElementChild?.classList.contains('daily-meal-workspace')).toBe(true);
  expect(screen.getByLabelText('Ngày').previousElementSibling?.classList.contains('visually-hidden')).toBe(true);
  expect(screen.getByLabelText('Tổng quan dinh dưỡng ngày').querySelectorAll('article')).toHaveLength(4);
  expect(screen.getByRole('article', { name: /Protein: đã ăn/u })).toBeTruthy();
  expect(screen.queryByText('Đã ăn / mục tiêu')).toBeNull();
  expect(screen.queryByText(/Đã lên kế hoạch/u)).toBeNull();
  const foodListHeading = screen.getByRole('heading', { name: 'Thực phẩm trong ngày' });
  for (const summary of ['Thêm thực phẩm vào ngày', 'Cài đặt mục tiêu và công cụ nâng cao']) {
    expect(screen.getByText(summary).compareDocumentPosition(foodListHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
  await user.click(screen.getByText('Cài đặt mục tiêu và công cụ nâng cao'));
  await user.click(await screen.findByRole('button',{name:'Lưu mục tiêu'}));
  await waitFor(()=>expect(screen.getByText(/kcal · Đạm/u)).toBeTruthy());

  expect(screen.queryByPlaceholderText('Ví dụ: Bữa trưa')).toBeNull();
  fireEvent.change(screen.getByLabelText(/Khối lượng dự kiến/u),{target:{value:'200'}});
  await user.click(screen.getByRole('button',{name:'Thêm thực phẩm'}));
  const foodHeading = await screen.findByRole('heading',{name:'Gạo (200 g)'});
  expect(foodHeading.closest('article')?.querySelector('select')).toBeNull();
  expect(foodHeading.closest('article')?.textContent).toContain('Chưa ăn');
  expect(foodHeading.closest('article')?.querySelector('dl')?.textContent).toContain('Protein5,4 gCarb56 gFat0,6 gKcal260 kcal');

  await user.click(screen.getByRole('button',{name:'Đánh dấu đã ăn'}));
  await waitFor(()=>expect(screen.getAllByText('260 kcal').length).toBeGreaterThan(0));
  expect(screen.getByText('Đã ăn')).toBeTruthy();
  expect(screen.getByRole('button',{name:'Hoàn tác đã ăn'})).toBeTruthy();
  expect(screen.queryByRole('button',{name:'Sửa mục thực phẩm'})).toBeNull();
  expect(screen.queryByRole('button',{name:'Xóa khỏi ngày'})).toBeNull();
  expect((await listPantry025())[0].stockMg).toBe('300000');
  expect(screen.queryByText('Tùy chọn khác')).toBeNull();
  const currentDate = (screen.getByLabelText('Ngày') as HTMLInputElement).value;
  fireEvent.change(screen.getByLabelText('Ngày'),{target:{value:''}});
  expect((screen.getByLabelText('Ngày') as HTMLInputElement).value).toBe(currentDate);
  const currentMeal = (await getDaily025(currentDate)).plan?.meals[0];
  expect(currentMeal).toBeTruthy();
  const stateOperationId = crypto.randomUUID();
  await setMealState025({ mealId: currentMeal!.mealId, expectedRevision: currentMeal!.revision, toState: 'Completed', mutation: { operationId: stateOperationId, idempotencyKey: `test-completed:${stateOperationId}`, payloadVersion: 1 } });
  await user.click(screen.getByRole('button',{name:'Hoàn tác đã ăn'}));
  await waitFor(()=>expect(screen.getByRole('article', { name: /Kcal: đã ăn 0 kcal, mục tiêu [1-9]/u })).toBeTruthy());
  expect(screen.getByText('Chưa ăn')).toBeTruthy();
  expect(screen.queryByRole('button',{name:'Hoàn tác đã ăn'})).toBeNull();
  expect(screen.getByRole('button',{name:'Xóa khỏi ngày'})).toBeTruthy();
  expect((await listPantry025())[0].stockMg).toBe('500000');
  await user.click(screen.getByRole('button',{name:'Sửa mục thực phẩm'}));
  fireEvent.change(screen.getByLabelText(/Lượng dự kiến/u),{target:{value:'100'}});
  await user.click(screen.getByRole('button',{name:'Lưu khối lượng'}));
  await user.click(screen.getByRole('button',{name:'Đánh dấu đã ăn'}));
  await waitFor(()=>expect(screen.getAllByText('130 kcal').length).toBeGreaterThan(0));
  expect(screen.getByRole('heading', { name: 'Gạo (100 g)' })).toBeTruthy();
  expect((await listPantry025())[0].stockMg).toBe('400000');

  await user.click(screen.getByRole('button',{name:'Tuần'}));
  const weekOverview = await screen.findByLabelText('Tổng quan dinh dưỡng tuần');
  expect(weekOverview.querySelectorAll('article')).toHaveLength(4);
  const weekKcal = screen.getByRole('article', { name: /Kcal: đã ăn 130 kcal, mục tiêu [1-9]/u });
  const weekKcalLabel = weekKcal.getAttribute('aria-label');
  await user.click(screen.getByRole('button', { name: 'Tháng' }));
  expect(await screen.findByLabelText('Tổng quan dinh dưỡng tháng')).toBeTruthy();
  await waitFor(() => expect(screen.getByRole('article', { name: /^Kcal:/u }).getAttribute('aria-label')).not.toBe(weekKcalLabel));
});

test('rejects macro percentages that do not total one hundred percent', async () => {
  await seed(); const user=userEvent.setup(); render(<DailyMealWorkspace profile={profile}/>); await act(async()=>undefined);
  await user.click(screen.getByText('Cài đặt mục tiêu và công cụ nâng cao'));
  fireEvent.change(screen.getByLabelText(/^Đạm/u),{target:{value:'10'}});
  await user.click(screen.getByRole('button',{name:'Lưu mục tiêu'}));
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('100%'));
});

test('saves personal metrics from nutrition settings through the profile boundary', async () => {
  await seed(); const user = userEvent.setup(); const onProfileSaved = jest.fn();
  render(<DailyMealWorkspace profile={profile} onProfileSaved={onProfileSaved}/>); await act(async()=>undefined);
  await user.click(screen.getByText('Cài đặt mục tiêu và công cụ nâng cao'));
  fireEvent.change(screen.getByLabelText(/^Tuổi/u), { target: { value: '31' } });
  fireEvent.change(screen.getByLabelText(/^Giới tính sinh học/u), { target: { value: 'female' } });
  fireEvent.change(screen.getByLabelText(/^Chiều cao/u), { target: { value: '171.5' } });
  fireEvent.change(screen.getByLabelText(/^Cân nặng/u), { target: { value: '72.5' } });
  fireEvent.change(screen.getByLabelText(/^Mức vận động/u), { target: { value: 'active' } });
  await user.click(screen.getByRole('button', { name: 'Lưu thông số bản thân' }));

  await waitFor(() => expect(onProfileSaved).toHaveBeenCalledTimes(1));
  expect(onProfileSaved).toHaveBeenCalledWith(expect.objectContaining({ age:31, sex:'female', heightCm:171.5, weightKg:72.5, activityLevel:'active' }));
  expect(await getProfile()).toEqual(expect.objectContaining({ age:31, sex:'female', heightCm:171.5, weightKg:72.5, activityLevel:'active' }));
  expect(screen.getByRole('status').textContent).toContain('Đã cập nhật thông số bản thân');
});

test('previews multiple days, toggles usage and hides unplanned recording', async () => {
  await seed();
  const current=(await listPantry025())[0];const refill=crypto.randomUUID();
  await adjustPantry025({itemId:current.itemId,foodId:current.foodId,deltaMg:'10000000',expectedRevision:current.revision,operationId:refill,idempotencyKey:`refill:${refill}`,payloadVersion:1});
  const user=userEvent.setup();render(<DailyMealWorkspace profile={profile}/>);await act(async()=>undefined);
  await user.click(screen.getByText('Cài đặt mục tiêu và công cụ nâng cao'));
  expect(screen.queryByRole('heading',{name:'Ghi món ngoài kế hoạch'})).toBeNull();
  expect(screen.queryByRole('button',{name:'Ghi món ngoài kế hoạch'})).toBeNull();
  await user.click(await screen.findByRole('button',{name:'Lưu mục tiêu'}));
  fireEvent.change(screen.getByLabelText('Số ngày'),{target:{value:'2'}});
  await user.click(screen.getByRole('button',{name:'Xem trước'}));
  expect(await screen.findByLabelText('Bản xem trước thực đơn')).toBeTruthy();
  expect((await screen.findAllByText('Thiếu trong kho')).length).toBe(2);
  fireEvent.change(screen.getByLabelText(/Khối lượng dự kiến/u),{target:{value:'100,000'}});
  await user.click(screen.getByRole('button',{name:'Thêm thực phẩm'}));
  expect(await screen.findByRole('heading',{name:'Gạo (100 g)'})).toBeTruthy();

  await user.click(screen.getByRole('button',{name:'Sửa mục thực phẩm'}));
  fireEvent.change(screen.getByLabelText(/Lượng dự kiến/u),{target:{value:'100'}});
  await user.click(screen.getByRole('button',{name:'Lưu khối lượng'}));
  await user.click(screen.getByRole('button',{name:'Đánh dấu đã ăn'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Hoàn tác đã ăn'})).toBeTruthy());
  expect(screen.queryByRole('button',{name:'Sửa mục thực phẩm'})).toBeNull();
  await user.click(screen.getByRole('button',{name:'Hoàn tác đã ăn'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Sửa mục thực phẩm'})).toBeTruthy());
  await user.click(screen.getByRole('button',{name:'Sửa mục thực phẩm'}));
  fireEvent.change(screen.getByLabelText(/Lượng dự kiến/u),{target:{value:'50'}});
  await user.click(screen.getByRole('button',{name:'Lưu khối lượng'}));
  await user.click(screen.getByRole('button',{name:'Đánh dấu đã ăn'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Hoàn tác đã ăn'})).toBeTruthy());
  expect(screen.queryByText('Tùy chọn khác')).toBeNull();

  await user.click(screen.getByRole('button',{name:'Chọn từ kho'}));
  await waitFor(()=>expect(screen.getByRole('status').textContent).toContain('Đã chọn'));
});

test('offers an icon action to buy exactly the missing pantry amount', async () => {
  await seed();
  const current=(await listPantry025())[0];const reduce=crypto.randomUUID();
  await adjustPantry025({itemId:current.itemId,foodId:current.foodId,deltaMg:'-450000',expectedRevision:current.revision,operationId:reduce,idempotencyKey:`reduce:${reduce}`,payloadVersion:1});
  const user=userEvent.setup();render(<DailyMealWorkspace profile={profile}/>);await act(async()=>undefined);
  fireEvent.change(screen.getByLabelText(/Khối lượng dự kiến/u),{target:{value:'200'}});
  await user.click(screen.getByRole('button',{name:'Thêm thực phẩm'}));
  const eat = await screen.findByRole('button',{name:'Đánh dấu đã ăn'});
  expect(eat.hasAttribute('disabled')).toBe(true);
  await user.click(screen.getByRole('button',{name:'Đã mua bù 150 g'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Đánh dấu đã ăn'}).hasAttribute('disabled')).toBe(false));
  expect((await listPantry025())[0].stockMg).toBe('200000');
  await user.click(screen.getByRole('button',{name:'Đánh dấu đã ăn'}));
  await waitFor(()=>expect(screen.getByText('Đã ăn')).toBeTruthy());
  expect((await listPantry025())[0].stockMg).toBe('0');
});

test('confirms before removing an uneaten food from the active day', async () => {
  await seed();
  const user = userEvent.setup();
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<DailyMealWorkspace profile={profile}/>); await act(async()=>undefined);
  fireEvent.change(screen.getByLabelText(/Khối lượng dự kiến/u), { target: { value: '120' } });
  await user.click(screen.getByRole('button', { name: 'Thêm thực phẩm' }));
  expect(await screen.findByRole('heading', { name: 'Gạo (120 g)' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Xóa khỏi ngày' }));
  expect(screen.getByRole('heading', { name: 'Gạo (120 g)' })).toBeTruthy();
  expect(confirm).toHaveBeenCalledTimes(1);

  await user.click(screen.getByRole('button', { name: 'Xóa khỏi ngày' }));
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Gạo (120 g)' })).toBeNull());
  expect(screen.getByText('Chưa có thực phẩm nào trong ngày này.')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('Đã xóa thực phẩm khỏi ngày');
  expect(confirm).toHaveBeenCalledTimes(2);
  confirm.mockRestore();
});

test('filters the food picker without requiring Vietnamese diacritics', async () => {
  await seed(); await seedFood('Ức gà');
  const user = userEvent.setup(); render(<DailyMealWorkspace profile={profile}/>); await act(async()=>undefined);
  const picker = screen.getByRole('combobox', { name: 'Thực phẩm' }) as HTMLInputElement;
  expect(screen.queryByLabelText('Tìm thực phẩm')).toBeNull();
  await user.click(picker);
  expect(screen.getByRole('listbox').querySelectorAll('[role="option"]')).toHaveLength(1);

  await user.clear(picker);
  await waitFor(() => expect(screen.getByRole('listbox').querySelectorAll('[role="option"]')).toHaveLength(2));
  await user.type(picker, 'uc ga');
  await waitFor(() => expect(screen.getByRole('listbox').querySelectorAll('[role="option"]')).toHaveLength(1));
  await user.click(screen.getByRole('option', { name: 'Ức gà' }));
  expect(picker.value).toBe('Ức gà');
  expect(screen.getByRole('button', { name: 'Thêm thực phẩm' }).hasAttribute('disabled')).toBe(false);

  await user.clear(picker); await user.type(picker, 'không tồn tại');
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Không tìm thấy thực phẩm phù hợp'));
  expect(screen.queryByRole('button', { name: 'Thêm thực phẩm' })).toBeNull();
});
