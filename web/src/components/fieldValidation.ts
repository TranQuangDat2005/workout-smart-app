export type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export function decimal(raw: unknown) {
  if (typeof raw !== 'string' || !/^[-+]?\d+(?:[.,]\d+)?$/.test(raw.trim())) return NaN;
  return Number(raw.trim().replace(',', '.'));
}
export function fieldError(field: Field): string | undefined {
  if (field.matches(':disabled') || (field instanceof HTMLInputElement && field.readOnly)) return;
  const v = field.value;
  if (field.dataset.decimals !== undefined && v && !v.trim())
    return 'Xóa khoảng trắng hoặc nhập số.';
  const valid = field.validity;
  if (valid.badInput) return 'Nhập giá trị hợp lệ.';
  if (valid.valueMissing || (field.required && !v.trim())) return 'Không được để trống.';
  if (!v) return;
  if (
    field instanceof HTMLInputElement &&
    (field.dataset.decimals !== undefined || field.type === 'number')
  ) {
    const places = Number(
      field.dataset.decimals ??
        (field.step === 'any' ? 15 : (field.step?.split('.')[1]?.length ?? 0)),
    );
    const n = decimal(v);
    if (
      !Number.isFinite(n) ||
      !Number.isSafeInteger(Math.round(n * 10 ** Math.min(places, 3))) ||
      (v.trim().split(/[.,]/)[1]?.length ?? 0) > places
    )
      return places === 0
        ? 'Nhập số nguyên.'
        : 'Nhập số có tối đa ' + places + ' chữ số sau dấu phẩy.';
    if ((field.min !== '' && n < Number(field.min)) || (field.max !== '' && n > Number(field.max)))
      return field.min && field.max
        ? 'Nhập từ ' + field.min + ' đến ' + field.max + '.'
        : field.min
          ? 'Giá trị tối thiểu là ' + field.min + '.'
          : 'Giá trị tối đa là ' + field.max + '.';
    if (field.dataset.half && !Number.isInteger(n * 2)) return 'Nhập theo bước 0,5.';
    if (valid.stepMismatch) return 'Nhập theo bước ' + field.step + '.';
  }
  if (
    field instanceof HTMLInputElement &&
    field.type === 'email' &&
    (valid.typeMismatch || !/^\S+@[^\s@]+\.[^\s@]+$/.test(v))
  )
    return 'Nhập email hợp lệ, ví dụ ten@example.com.';
  if (valid.typeMismatch) return 'Nhập địa chỉ đầy đủ, gồm cả giao thức.';
  if (!(field instanceof HTMLSelectElement)) {
    if (field.minLength > 0 && v.length < field.minLength)
      return 'Cần ít nhất ' + field.minLength + ' ký tự.';
    if (field.maxLength > 0 && v.length > field.maxLength)
      return 'Tối đa ' + field.maxLength + ' ký tự.';
  }
  if (field.dataset.apiKey !== undefined && !/^[\x21-\x7e]{8,512}$/.test(v.trim()))
    return 'Khóa API phải có 8 đến 512 ký tự và không chứa khoảng trắng.';
  if (!valid.valid) return 'Kiểm tra lại giá trị đã nhập.';
}
