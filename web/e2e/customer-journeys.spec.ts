import { readFile } from 'node:fs/promises';
import { register } from './register';
import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

async function onboard(page: Page, name: string) {
  await register(page);
  await page.getByLabel('Tên hiển thị').fill(name);
  await page.getByLabel('Tuổi').fill('30');
  await page.getByLabel('Giới tính sinh học').selectOption('male');
  await page.getByLabel('Chiều cao (cm)').fill('170');
  await page.getByLabel('Cân nặng (kg)').fill('70');
  await page.getByLabel('Mức vận động').selectOption('moderate');
  await page.getByLabel('Mục tiêu chính').selectOption('weight_loss');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page.locator('.today-hero').filter({hasText:'Buổi tập hôm nay'})).toBeVisible();
  await expect(page.getByText(name, { exact: true })).toBeAttached();
}

async function addExercise(page: Page, name = 'Chống đẩy') {
  await page.getByRole('button', { name: 'Kho bài tập' }).click();
  await page.getByText('Tạo bài tập tùy chỉnh',{exact:true}).click();
  await page.getByLabel('Tên bài tập').fill(name);
  await page.getByRole('textbox', { name: 'Nhóm cơ', exact: true }).fill('Ngực');
  await page.getByRole('textbox', { name: 'Dụng cụ', exact: true }).fill('Cơ thể');
  await page.getByRole('button', { name: 'Tạo bài tập' }).click();
}

function watchPageErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  return errors;
}

test('new users can leave empty history and cancel profile edits', async ({page}) => {
  await onboard(page,'Hồ sơ gốc');
  await page.getByRole('button',{name:'Lịch sử',exact:true}).click();
  await expect(page.getByText('Chưa có buổi tập hoàn tất.')).toBeVisible();
  await page.getByRole('button',{name:'Về Hôm nay'}).click();
  await expect(page.getByRole('button',{name:'Thêm bài tập'})).toBeVisible();
  await page.getByRole('button',{name:'Sửa hồ sơ'}).click();
  await page.getByLabel('Tên hiển thị').fill('Bản nháp');
  await page.getByRole('button',{name:'Hủy',exact:true}).click();
  await page.getByRole('button',{name:'Sửa hồ sơ'}).click();
  await expect(page.getByLabel('Tên hiển thị')).toHaveValue('Hồ sơ gốc');
});

test('statistics lets users switch to a custom date range',async ({page})=>{
  await onboard(page,'E2E Thống kê');
  await page.getByRole('button',{name:'Thống kê',exact:true}).click();
  await expect(page.getByText('Chưa có bữa ăn nào được ghi nhận trong khoảng này.')).toBeVisible();
  await page.getByLabel('Khoảng thống kê').selectOption('custom');
  await page.getByLabel('Từ ngày thống kê').fill('2026-01-01');
  await page.getByLabel('Đến ngày thống kê').fill('2026-02-01');
  await expect(page.getByRole('heading',{name:'Lịch sử dinh dưỡng'})).toBeVisible();
  await expect(page.getByText('Chưa có bữa ăn nào được ghi nhận trong khoảng này.')).toBeVisible();
});

test('campaign reports invalid names and supports queueing and cancellation',async ({page})=>{
  await onboard(page,'E2E Chiến dịch');
  await page.getByRole('button',{name:'Lịch tập',exact:true}).click();
  await page.getByText('Lên chiến dịch tập luyện').click();
  const name = page.getByLabel('Tên chiến dịch',{exact:true});
  const queue = page.getByRole('button',{name:'Thêm vào hàng đợi'});
  await name.fill('   ');
  await queue.click();
  await expect(page.getByRole('alert')).toContainText('Tên chiến dịch không được để trống.');
  await name.fill('Kế hoạch sức bền');
  await page.getByLabel('Ngày bắt đầu Campaign').fill('2099-01-01');
  await queue.click();
  await expect(page.getByText('Kế hoạch sức bền',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Hủy Kế hoạch sức bền'}).click();
  await expect(page.getByRole('button',{name:'Hủy Kế hoạch sức bền'})).toHaveCount(0);
  await expect(page.getByText(/Đã hủy/)).toBeVisible();
});

test('users can download the food CSV sample, preview it and confirm import',async ({page})=>{
  await onboard(page,'E2E Nhập dữ liệu');
  await page.getByRole('button',{name:'Dữ liệu thực phẩm'}).click();
  await page.setViewportSize({width:390,height:844});
  await page.getByText('Nhập từ CSV hoặc Excel',{exact:true}).click();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('link',{name:'Tải tệp CSV mẫu'}).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('mau-du-lieu-thuc-pham.csv');
  await page.getByLabel('Chọn file thực phẩm').setInputFiles({
    name:download.suggestedFilename(),
    mimeType:'text/csv',
    buffer:await readFile(await download.path()),
  });
  await expect(page.getByRole('cell',{name:'Món minh họa'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Món minh họa'})).toHaveCount(0);
  await page.getByRole('button',{name:'Nhập 1 dòng hợp lệ'}).click();
  await expect(page.getByRole('heading',{name:'Món minh họa'})).toBeVisible();
});

test('workout result is snapshotted in history and survives reload', async ({ page }) => {
  const pageErrors = watchPageErrors(page);
  await onboard(page, 'E2E Workout');
  await addExercise(page);

  await page.getByRole('button', { name: 'Lịch tập', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm bài tập từ kho' }).click();
  await page.getByText('Chống đẩy', { exact: true }).last().click();
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bắt đầu tập' })).toBeEnabled();
  await page.getByRole('button', { name: 'Bắt đầu tập' }).click();

  const exercise = page.locator('article.session-exercise').filter({
    has: page.getByRole('heading', { name: 'Chống đẩy' }),
  });
  await exercise.getByLabel('Số lần thực tế').fill('10');
  await exercise.getByLabel('Tạ (kg)').fill('20');
  await exercise.getByText('Độ khó, mức đau và kiểu hiệp').click();
  await exercise.getByLabel('RPE',{exact:true}).fill('8');
  await exercise.getByLabel('RIR',{exact:true}).fill('2');
  await exercise.getByLabel('Mức đau').fill('0');
  await exercise.getByRole('button', { name: 'Hoàn thành hiệp 1' }).click();
  await expect(exercise.getByText(/Hiệp 1: 10 lần · 20 kg/)).toBeVisible();
  await page.getByRole('button', { name: 'Bỏ qua', exact: true }).click();
  await page.getByRole('button', { name: 'Kết thúc buổi' }).click();

  await expect(page.getByRole('heading', { name: 'Lịch sử buổi tập' })).toBeVisible();
  await expect(page.getByText(/hiệp 1: 10 lần · 20 kg/i)).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Lịch sử' }).click();
  await expect(page.getByText(/hiệp 1: 10 lần · 20 kg/i)).toBeVisible();
  expect(pageErrors, pageErrors.join('\n')).toEqual([]);
});

test('exercise CSV previews valid and invalid rows and saves only after confirmation',async ({page},testInfo)=>{
  await onboard(page,'E2E Nhập bài tập');
  await page.getByRole('button',{name:'Kho bài tập',exact:true}).click();
  await page.getByText('Nhập bài tập từ CSV',{exact:true}).click();
  await expect(page.getByRole('link',{name:'Tải tệp CSV mẫu'})).toHaveAttribute('href','/mau-kho-bai-tap.csv');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Chọn tệp CSV',exact:true}).click();
  await (await chooser).setFiles({
    name:'bai-tap.csv',
    mimeType:'text/csv',
    buffer:Buffer.from('Tên bài tập;Nhóm cơ;Dụng cụ;Kiểu đo\nPlank nghiêng;Core;Thảm;Thời lượng\nPlank nghiêng;Core;Thảm;Thời lượng\nKéo dây;Lưng;Dây;Số lần\nSai;Ngực;Tạ;kg'),
  });
  const preview = page.getByRole('region',{name:'Xem trước bài tập'});
  await expect(preview.getByRole('cell',{name:'Plank nghiêng'})).toBeVisible();
  await expect(page.getByText(/Dòng 3: Tên bài tập đã tồn tại/)).toBeVisible();
  await expect(page.getByText(/Dòng 5: Kiểu đo/)).toBeVisible();
  await expect(page.getByRole('heading',{name:'Plank nghiêng'})).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('exercise-csv-mobile.png'),animations:'disabled'});
  // A rejected save keeps the same preview open for a retry.
  await page.route('**/api/account/state',route=>route.fulfill({status:503,json:{error:'Chưa lưu được dữ liệu.'}}),{times:1});
  await page.getByRole('button',{name:'Nhập 2 bài tập'}).click();
  await expect(page.getByRole('alert')).toContainText('Chưa lưu được dữ liệu.');
  await expect(preview).toBeVisible();
  await page.getByRole('button',{name:'Nhập 2 bài tập'}).click();
  await expect(page.getByRole('status')).toContainText('Đã nhập 2 bài tập.');
  await page.setViewportSize({width:1280,height:900});
  await page.reload();
  await page.getByRole('button',{name:'Kho bài tập',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Plank nghiêng'})).toHaveCount(1);
  await expect(page.getByRole('heading',{name:'Kéo dây'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Sai',exact:true})).toHaveCount(0);
});

test('weekly CSV sample previews both targets and appends them after confirmation',async ({page},testInfo)=>{
  await onboard(page,'E2E Nhập lịch tuần');
  const catalog = await page.request.get('/mau-kho-bai-tap.csv');
  await page.getByRole('button',{name:'Kho bài tập',exact:true}).click();
  await page.getByText('Nhập bài tập từ CSV',{exact:true}).click();
  await page.getByLabel('Chọn tệp CSV bài tập').setInputFiles({name:'kho.csv',mimeType:'text/csv',buffer:await catalog.body()});
  await page.getByRole('button',{name:'Nhập 2 bài tập'}).click();
  await expect(page.getByRole('heading',{name:'Plank'})).toBeVisible();
  await page.getByRole('button',{name:'Lịch tập',exact:true}).click();
  await page.getByRole('button',{name:/^Thứ hai/}).click();
  await page.getByText('Nhập lịch tuần từ CSV',{exact:true}).click();
  const sampleLink = page.getByRole('link',{name:'Tải tệp CSV mẫu'});
  await expect(sampleLink).toHaveAttribute('download','');
  const sample = await page.request.get('/mau-lich-tap-tuan.csv');
  expect(sample.ok()).toBe(true);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Chọn tệp CSV',exact:true}).click();
  await (await chooser).setFiles({
    name:'lich-tuần.csv',mimeType:'text/csv',
    buffer:Buffer.from((await sample.text()).trimEnd()+'\nThứ hai;Chống đẩy;3;10;;60\nChủ nhật;Không có;2;10;;0'),
  });
  const preview = page.getByRole('region',{name:'Xem trước lịch tuần'});
  const card = page.locator('.schedule-day-card');
  await expect(preview.getByRole('row',{name:/Thứ hai.*12 lần.*60 giây/})).toBeVisible();
  await expect(preview.getByRole('row',{name:/Thứ tư.*45 giây.*30 giây/})).toBeVisible();
  await expect(page.getByText(/Dòng 4:.*đã có trong lịch/)).toBeVisible();
  await expect(page.getByText(/Dòng 5:.*trong Kho bài tập/)).toBeVisible();
  await expect(card.getByText('Chống đẩy',{exact:true})).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
  await expect(page.getByText('Cuộn ngang bảng để xem thời gian nghỉ.')).toBeVisible();
  expect(await preview.evaluate(element=>element.scrollWidth>element.clientWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('weekly-csv-mobile.png'),animations:'disabled'});
  await page.getByRole('button',{name:'Nhập 2 bài tập'}).click();
  await expect(page.getByRole('status')).toContainText('Đã nhập 2 bài tập vào lịch tuần.');
  await expect(card.getByLabel('Hiệp Chống đẩy')).toHaveValue('3');
  await expect(card.getByLabel('Target Chống đẩy',{exact:true})).toHaveValue('12');
  await expect(card.getByLabel('Nghỉ Chống đẩy')).toHaveValue('60');
  await page.setViewportSize({width:1280,height:900});
  await page.reload();
  await page.getByRole('button',{name:'Lịch tập',exact:true}).click();
  await page.getByRole('button',{name:/^Thứ tư/}).click();
  await expect(card.getByLabel('Hiệp Plank')).toHaveValue('3');
  await expect(card.getByLabel('Target Plank',{exact:true})).toHaveValue('45');
  await expect(card.getByLabel('Nghỉ Plank')).toHaveValue('30');
});

test('thực phẩm trong ngày và tồn kho được lưu sau khi tải lại', async ({ page }) => {
  const pageErrors = watchPageErrors(page);
  await onboard(page, 'E2E Nutrition');

  await page.getByRole('button', { name: 'Dữ liệu thực phẩm' }).click();
  await page.getByPlaceholder('Ví dụ: ức gà').fill('Cơm trắng');
  await page.getByLabel(/Năng lượng/).fill('130');
  await page.getByLabel(/^Đạm/).fill('2.7');
  await page.getByLabel(/^Carb/).fill('28');
  await page.getByLabel(/^Chất béo/).fill('0.3');
  await page.getByRole('button', { name: 'Thêm thực phẩm' }).click();
  await expect(page.getByRole('heading', { name: 'Cơm trắng' })).toBeVisible();

  await page.getByRole('button', { name: 'Kho thực phẩm', exact: true }).click();
  await page.getByLabel(/^Khối lượng/).fill('1000');
  await page.getByLabel('Hạn dùng').fill('2027-12-31');
  await page.getByRole('button', { name: 'Lưu thay đổi kho' }).click();
  await expect(page.getByRole('heading', { name: 'Cơm trắng' })).toBeVisible();

  await page.getByRole('button', { name: 'Thực đơn', exact: true }).click();
  await page.getByText('Cài đặt mục tiêu và công cụ nâng cao').click();
  await page.getByRole('button', { name: 'Lưu mục tiêu' }).click();
  await page.getByLabel(/^Khối lượng dự kiến/).fill('150');
  await page.getByRole('button', { name: 'Thêm thực phẩm' }).click();
  await expect(page.getByRole('heading', { name: 'Cơm trắng (150 g)' })).toBeVisible();
  await page.getByRole('button', { name: 'Đánh dấu đã ăn' }).click();
  await expect(page.getByText('Đã ăn', { exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: /Kcal: đã ăn 195 kcal/u })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hoàn tác đã ăn' })).toBeVisible();
  await page.getByRole('button', { name: 'Hoàn tác đã ăn' }).click();
  await expect(page.getByRole('button', { name: 'Đánh dấu đã ăn' })).toBeVisible();
  await expect(page.getByRole('article', { name: /Kcal: đã ăn 0 kcal/u })).toBeVisible();
  await page.getByRole('button', { name: 'Thống kê', exact: true }).click();
  await expect(page.getByText('Chưa có bữa ăn nào được ghi nhận trong khoảng này.')).toBeVisible();
  await page.getByRole('button', { name: 'Thực đơn', exact: true }).click();
  await page.getByRole('button', { name: 'Sửa mục thực phẩm' }).click();
  await page.getByLabel(/^Lượng dự kiến/).fill('100');
  await page.getByRole('button', { name: 'Lưu khối lượng' }).click();
  await page.getByRole('button', { name: 'Đánh dấu đã ăn' }).click();
  await expect(page.getByText('Tùy chọn khác')).toHaveCount(0);

  await page.reload();
  await page.getByRole('button', { name: 'Thực đơn', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cơm trắng (100 g)' })).toBeVisible();
  await expect(page.getByText('Tùy chọn khác')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  const foodCard = page.locator('article.meal-card');
  expect(await foodCard.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await foodCard.locator('.food-action-button').first().evaluate(element => element.getBoundingClientRect().width)).toBeLessThanOrEqual(40);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: 'Kho thực phẩm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cơm trắng' })).toBeVisible();
  await expect(page.getByText('900 g',{exact:true})).toBeVisible();
  await page.getByRole('button', { name: 'Thống kê', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Dinh dưỡng theo ngày' })).toContainText('130 kcal');
  await expect(page.getByText('Buổi đã hoàn thành')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Kỷ lục cá nhân' })).toHaveCount(0);
  expect(pageErrors, pageErrors.join('\n')).toEqual([]);
});

test('offline assistant confirms preview and browser settings keep native boundaries', async ({ page }) => {
  const pageErrors = watchPageErrors(page);
  await onboard(page, 'E2E Assistant');

  await page.getByRole('button', { name: 'Trợ lý AI' }).click();
  await expect(page.getByRole('complementary', { name: 'Trợ lý AI' })).toBeVisible();
  await page.getByLabel('Tin nhắn cho trợ lý').fill('Tôi nên giảm bao nhiêu calo?');
  await page.getByRole('button', { name: 'Gửi' }).click();
  await expect(page.getByRole('heading', { name: 'Xem trước thay đổi' })).toBeVisible();
  const proposalActions = page.getByRole('button', { name: 'Xác nhận áp dụng' }).locator('..');
  await expect(proposalActions).toHaveCSS('gap', '8px');
  await expect(proposalActions).toHaveCSS('flex-wrap', 'wrap');
  await page.getByRole('button', { name: 'Xác nhận áp dụng' }).click();
  await expect(page.getByText('Đã áp dụng sau xác nhận.')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Sửa hồ sơ' }).click();
  await expect(page.getByLabel('Tự điều chỉnh')).toBeChecked();
  await expect(page.getByLabel('Điều chỉnh so với TDEE (kcal/ngày)')).not.toHaveValue('');
  await page.getByRole('button', { name: 'Hủy' }).click();
  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByRole('heading', { name: 'Dữ liệu trên nhiều thiết bị' })).toBeVisible();
  await expect(page.getByText(/đăng nhập cùng tài khoản/i)).toBeVisible();
  await expect(page.getByText(/import bundle V1/i)).toHaveCount(0);
  await expect(page.getByLabel('API key OpenAI')).toHaveCount(0);
  await expect(page.getByLabel('API key provider')).toHaveCount(0);

  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const severe = accessibility.violations.filter(
    violation => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(severe, JSON.stringify(severe, null, 2)).toEqual([]);
  expect(pageErrors, pageErrors.join('\n')).toEqual([]);
});

test('assistant panel becomes a closable overlay on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await onboard(page, 'E2E Panel');
  await page.getByRole('button',{name:'Mở điều hướng'}).click();
  await page.getByRole('button', { name: 'Trợ lý AI' }).click();
  const panel = page.getByRole('complementary', { name: 'Trợ lý AI' });
  await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS('position', 'fixed');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

for (const width of [390,1280]) test(`AI providers can be selected from settings at ${width}px`, async ({ page }, testInfo) => {
  let sends = 0;
  const prompt = 'Cách mở lịch tập?';
  await page.route('**/api/account/state',async route => {
    const response = await route.fetch();
    if (route.request().method() !== 'GET' || !response.ok()) return route.fulfill({ response });
    const state = await response.json();
    const providers = [
      {id:'groq',name:'Groq',model:'openai/gpt-oss-20b',configured:true},
      {id:'gemini',name:'Google Gemini',model:'gemini-3.1-flash-lite',configured:true},
      {id:'openai',name:'OpenAI',model:'gpt-5-mini',configured:false},
      {id:'openrouter',name:'OpenRouter',model:'openai/gpt-oss-20b',configured:false},
    ];
    return route.fulfill({ response, json:{...state,assistant:{providers}} });
  });
  await page.route('**/api/account/assistant',async route => {
    const body = route.request().postDataJSON();
    expect(body.prompt).toBe(prompt);
    sends++;
    expect(body.providerId).toBe(sends === 1 ? 'groq' : 'gemini');
    if (sends === 1) return route.fulfill({status:429,json:{error:'Groq đang giới hạn lượt gọi.'}});
    return route.fulfill({json:{text:'Mở mục Lịch tập.'}});
  });
  await page.setViewportSize({width,height:844});
  await onboard(page,'E2E AI');
  if (width < 900) await page.getByRole('button',{name:'Mở điều hướng'}).click();
  await page.getByRole('navigation',{name:'Điều hướng chính'}).getByRole('button',{name:'Cài đặt'}).click();
  const list = page.getByRole('list',{name:'Trạng thái nhà cung cấp'});
  await expect(list.getByRole('listitem').filter({hasText:'Google Gemini'})).toContainText('Đã cấp khóa');
  await expect(list.getByRole('listitem').filter({has:page.getByText('OpenAI',{exact:true})})).toContainText('Chưa cấp khóa');
  await page.screenshot({path:testInfo.outputPath('ai-settings.png'),animations:'disabled'});
  await page.getByRole('button',{name:'Mở Trợ lý AI',exact:true}).click();
  const mode = page.getByLabel('Chế độ trả lời');
  await expect(mode).toHaveValue('');
  await expect(mode.locator('option')).toHaveText(['Ngoại tuyến','Groq · openai/gpt-oss-20b','Google Gemini · gemini-3.1-flash-lite']);
  await mode.selectOption('groq');
  await expect(page.getByText('Khi bấm Gửi, câu hỏi này được gửi đến Groq.')).toBeVisible();
  const input = page.getByLabel('Tin nhắn cho trợ lý');
  await input.fill(prompt);
  await page.getByRole('button',{name:'Gửi',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Groq đang giới hạn lượt gọi.');
  await expect(input).toHaveValue(prompt);
  await mode.selectOption('gemini');
  await expect(page.getByText('Khi bấm Gửi, câu hỏi này được gửi đến Google Gemini.')).toBeVisible();
  await expect(input).toHaveValue(prompt);
  await page.getByRole('button',{name:'Gửi',exact:true}).click();
  await expect(page.getByRole('log')).toContainText('Google Gemini');
  await expect(page.getByRole('log')).toContainText('Mở mục Lịch tập.');
  await expect(page.getByRole('heading',{name:'Xem trước thay đổi'})).toHaveCount(0);
  await page.screenshot({path:testInfo.outputPath('ai-assistant.png'),animations:'disabled'});
  await mode.selectOption('');
  await input.fill('Tôi nên giảm bao nhiêu calo?');
  await page.getByRole('button',{name:'Gửi',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Xem trước thay đổi'})).toBeVisible();
  expect(sends).toBe(2);
});
