import type { FoodReferenceDraft } from './food';
import { parseDelimitedLine } from '../delimitedText';

export type FoodImportCell = string | number | boolean | Date | null;

export interface FoodImportRow {
  readonly sourceRow: number;
  readonly name: string;
  readonly baseAmount: number;
  readonly protein: number;
  readonly carb: number;
  readonly fat: number;
  readonly calories: number;
}

export interface FoodImportIssue {
  readonly sourceRow?: number;
  readonly message: string;
}

// Data rows accepted from one file (FR-025-UI-037). Rows beyond it are not parsed.
const maxRows = 10_000;

export interface FoodImportParseResult {
  readonly rows: FoodImportRow[];
  readonly issues: FoodImportIssue[];
}

const columns = ['name', 'baseAmount', 'protein', 'carb', 'fat', 'calories'] as const;
type Column = typeof columns[number];

const aliases: Record<Column, readonly string[]> = {
  name: ['ten mon', 'ten thuc pham', 'name', 'food'],
  baseAmount: ['gram/ml', 'gram', 'grams', 'g/ml', 'khoi luong'],
  protein: ['protein', 'dam'],
  carb: ['carb', 'carbohydrate', 'tinh bot'],
  fat: ['fat', 'chat beo', 'beo'],
  calories: ['calo', 'kcal', 'calories', 'nang luong'],
};

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .replace(/^\uFEFF/u, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLocaleLowerCase('vi')
    .replace(/đ/gu, 'd')
    .replace(/[^a-z0-9/]+/gu, ' ')
    .trim();
}

export const foodImportNameKey = (value: string): string => normalizeText(value);

function parseNumber(value: FoodImportCell): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  let text = value.trim().replace(/\s/gu, '');
  if (!text) return undefined;
  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/u.test(text)) {
    text = text.replace(/\./gu, '').replace(',', '.');
  } else if (text.includes(',') && !text.includes('.')) {
    text = text.replace(',', '.');
  }
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
}

function columnMap(row: readonly FoodImportCell[]): Map<Column, number> | undefined {
  const result = new Map<Column, number>();
  row.forEach((cell, index) => {
    const normalized = normalizeText(cell);
    for (const column of columns) {
      if (!result.has(column) && aliases[column].includes(normalized)) result.set(column, index);
    }
  });
  return columns.every((column) => result.has(column)) ? result : undefined;
}

export function parseFoodImportRows(input: readonly (readonly FoodImportCell[])[]): FoodImportParseResult {
  const headerIndex = input.findIndex((row) => columnMap(row) !== undefined);
  if (headerIndex < 0) {
    return { rows: [], issues: [{ message: 'Không tìm thấy hàng tiêu đề Tên Món, Gram/ml, Protein, Carb, Fat, Calo.' }] };
  }
  const map = columnMap(input[headerIndex])!;
  const rows: FoodImportRow[] = [];
  const issues: FoodImportIssue[] = [];
  const names = new Set<string>();

  input.slice(headerIndex + 1, headerIndex + 1 + maxRows).forEach((source, offset) => {
    const sourceRow = headerIndex + offset + 2;
    if (source.every((cell) => normalizeText(cell) === '')) return;
    const name = String(source[map.get('name')!] ?? '').trim();
    const values = columns.slice(1).map((column) => parseNumber(source[map.get(column)!]));
    if (!name) {
      issues.push({ sourceRow, message: 'Thiếu tên món.' });
      return;
    }
    if (values.some((value) => value === undefined)) {
      issues.push({ sourceRow, message: 'Thiếu hoặc sai số ở Gram/ml, Protein, Carb, Fat hoặc Calo.' });
      return;
    }
    const [baseAmount, protein, carb, fat, calories] = values as number[];
    if (baseAmount <= 0 || protein < 0 || carb < 0 || fat < 0 || calories < 0) {
      issues.push({ sourceRow, message: 'Khối lượng phải lớn hơn 0 và dinh dưỡng không được âm.' });
      return;
    }
    if (protein > baseAmount || carb > baseAmount || fat > baseAmount) {
      issues.push({ sourceRow, message: `Gram/ml ${baseAmount} nhỏ hơn một giá trị macro; hãy nhập khối lượng gram/ml thật thay vì số khẩu phần.` });
      return;
    }
    const normalizedName = normalizeText(name);
    if (names.has(normalizedName)) {
      issues.push({ sourceRow, message: `Tên món “${name}” bị lặp trong file.` });
      return;
    }
    names.add(normalizedName);
    rows.push({ sourceRow, name, baseAmount, protein, carb, fat, calories });
  });
  if (input.length > headerIndex + 1 + maxRows) {
    issues.push({ message: 'File có quá 10.000 dòng dữ liệu; hãy chia thành nhiều file nhỏ.' });
  }
  return { rows, issues };
}

export function parseFoodDelimitedText(text: string): FoodImportParseResult {
  const lines = text.replace(/^\uFEFF/u, '').split(/\r?\n/u).filter((line) => line.trim());
  if (!lines.length) return { rows: [], issues: [{ message: 'File rỗng.' }] };
  const candidates = ['\t', ';', ','];
  const delimiter = candidates
    .map((candidate) => ({ candidate, score: lines.slice(0, 20).filter((line) => parseDelimitedLine(line, candidate).length >= 6).length }))
    .sort((left, right) => right.score - left.score)[0]?.candidate ?? ',';
  const matrix = lines.map((line) => parseDelimitedLine(line, delimiter));
  return parseFoodImportRows(matrix);
}

const fixed = (value: number, scale: number): string => Math.round(value * scale).toString();

export function foodImportDraft(row: FoodImportRow): FoodReferenceDraft {
  return {
    name: row.name,
    base_mg: fixed(row.baseAmount, 1000),
    nutrition: {
      protein_mg: fixed(row.protein, 1000),
      carb_mg: fixed(row.carb, 1000),
      fat_mg: fixed(row.fat, 1000),
      energy_mcal: fixed(row.calories, 1000),
    },
    provenance: 'user_imported_spreadsheet',
    verification: 'verified',
    kind: 'single',
    allergen_state: 'verified',
    allergens: [],
    dietary_tags: [],
    conversions: [],
  };
}
