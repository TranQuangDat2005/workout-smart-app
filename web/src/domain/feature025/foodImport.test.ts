import { foodImportDraft, parseFoodDelimitedText, parseFoodImportRows } from './foodImport';

const sample = [
  ['Thông tin món ăn:'],
  ['Tên Món', 'Gram/ml', 'Protein', 'Carb', 'Fat', 'Calo'],
  ['Americano', 100, '0,0', '0,0', '0,0', 5],
  ['Bánh bao nhân thịt', 1, '16,1', '48,1', '7,9', 328],
  ['Bánh Chưng', 100, '5,0', '27,0', '3,0', 165],
] as const;

test('finds a header after a title and keeps decimal comma values', () => {
  const result = parseFoodImportRows(sample);
  expect(result.rows).toHaveLength(2);
  expect(result.rows[0]).toMatchObject({ name: 'Americano', protein: 0, calories: 5 });
  expect(result.rows[1]).toMatchObject({ name: 'Bánh Chưng', carb: 27 });
  expect(result.issues[0]).toMatchObject({ sourceRow: 4 });
  expect(result.issues[0]?.message).toContain('khối lượng gram/ml thật');
});

test('parses tab and semicolon files without turning blanks into zero', () => {
  const tab = parseFoodDelimitedText('Thông tin món ăn:\nTên Món\tGram/ml\tProtein\tCarb\tFat\tCalo\nBánh cuốn\t100\t3,0\t16,8\t5,3\t129');
  expect(tab.rows[0]).toMatchObject({ name: 'Bánh cuốn', protein: 3, carb: 16.8 });
  const missing = parseFoodDelimitedText('Tên Món;Gram/ml;Protein;Carb;Fat;Calo\nMón thiếu;100;;10;2;120');
  expect(missing.rows).toEqual([]);
  expect(missing.issues[0]?.message).toContain('Thiếu hoặc sai số');
});

test('rejects duplicate names and builds the canonical fixed-point draft', () => {
  const result = parseFoodImportRows([
    ['Tên Món', 'Gram/ml', 'Protein', 'Carb', 'Fat', 'Calo'],
    ['Cơm', 100, 2.7, 28, 0.3, 130],
    ['cơm', 100, 2.7, 28, 0.3, 130],
  ]);
  expect(result.rows).toHaveLength(1);
  expect(result.issues[0]?.message).toContain('bị lặp');
  expect(foodImportDraft(result.rows[0]!)).toMatchObject({
    base_mg: '100000',
    nutrition: { protein_mg: '2700', energy_mcal: '130000' },
    kind: 'single',
  });
});

test('requires the expected header', () => {
  expect(parseFoodImportRows([['Tên', 'Khối lượng']]).rows).toEqual([]);
  expect(parseFoodImportRows([['Tên', 'Khối lượng']]).issues[0]?.message).toContain('Không tìm thấy');
});

test('warns only when the file carries more than 10.000 data rows', () => {
  const header = ['Tên Món', 'Gram/ml', 'Protein', 'Carb', 'Fat', 'Calo'];
  const dataRows = (count: number) => Array.from({ length: count }, (_, index) => [`Món ${index}`, 100, 2, 20, 1, 120]);
  const atLimit = parseFoodImportRows([header, ...dataRows(10_000)]);
  expect(atLimit.rows).toHaveLength(10_000);
  expect(atLimit.issues.some((issue) => issue.message.includes('quá'))).toBe(false);
  const overLimit = parseFoodImportRows([header, ...dataRows(10_001)]);
  // The cap and the warning stay in step: exactly the first 10.000 rows are kept.
  expect(overLimit.rows).toHaveLength(10_000);
  expect(overLimit.issues).toEqual([{ message: 'File có quá 10.000 dòng dữ liệu; hãy chia thành nhiều file nhỏ.' }]);
});
