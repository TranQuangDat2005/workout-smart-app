import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import ValidatedForm from './ValidatedForm';
import { decimal } from './fieldValidation';
import PasswordField from '../account/PasswordField';
import MacroForm from '../features/nutrition025/MacroForm';

const submit = () => fireEvent.click(screen.getByText('Lưu'));
test('reveals first error in collapsed settings and keeps input while correcting', () => {
  const save = jest.fn();
  render(
    <ValidatedForm onSubmit={save}>
      <input disabled required />
      <details>
        <summary>Tùy chọn</summary>
        <label>
          Tên
          <input name="title" required minLength={3} maxLength={8} />
        </label>
        <label>
          Độ khó
          <input data-decimals="1" min="0" max="10" data-half="true" />
        </label>
      </details>
      <button>Lưu</button>
    </ValidatedForm>,
  );
  const title = screen.getByLabelText('Tên');
  const score = screen.getByLabelText('Độ khó');
  const reject = (field: HTMLElement, value: string, expected: RegExp) => {
    fireEvent.input(field, { target: { value } });
    submit();
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(expected);
    expect(save).not.toHaveBeenCalled();
  };
  reject(title, '   ', /trống/);
  expect(title.closest('details')).toHaveAttribute('open');
  reject(title, 'a', /ít nhất 3/);
  reject(title, 'abcdefghij', /Tối đa 8/);
  fireEvent.input(title, { target: { value: 'Squat' } });
  reject(score, ' ', /khoảng trắng/);
  reject(score, '1e2', /chữ số/);
  reject(score, '9,20', /chữ số/);
  reject(score, '10.5', /đến 10/);
  reject(score, '9,2', /bước 0,5/);
  fireEvent.input(score, { target: { value: '9,5' } });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(title).toHaveValue('Squat');
  submit();
  expect(save).toHaveBeenCalledTimes(1);
  expect(decimal('9,5')).toBe(9.5);
  expect(decimal(null)).toBeNaN();
});
test('validates email and password and reveals only on request', () => {
  const save = jest.fn();
  render(
    <ValidatedForm onSubmit={save}>
      <label>
        Email
        <input type="email" defaultValue="a@b" />
      </label>
      <PasswordField register />
      <button>Lưu</button>
    </ValidatedForm>,
  );
  submit();
  expect(screen.getByRole('alert')).toHaveTextContent(/email hợp lệ/);
  fireEvent.input(screen.getByLabelText('Email'), { target: { value: 'a@b.test' } });
  const password = screen.getByLabelText('Mật khẩu');
  fireEvent.input(password, { target: { value: 'short' } });
  submit();
  expect(password).toHaveFocus();
  fireEvent.click(screen.getByLabelText('Hiện mật khẩu'));
  expect(password).toHaveAttribute('type', 'text');
  fireEvent.click(screen.getByLabelText('Ẩn mật khẩu'));
  expect(password).toHaveAttribute('type', 'password');
  expect(save).not.toHaveBeenCalled();
  fireEvent.input(password, { target: { value: 'long-enough-example' } });
  submit();
  expect(save).toHaveBeenCalledTimes(1);
});
test('distinguishes empty macro from explicit zero and checks basis points', () => {
  const save = jest.fn();
  render(<MacroForm busy={false} save={save} />);
  const protein = screen.getByLabelText(/Đạm/);
  const fat = screen.getByLabelText(/Béo/);
  const confirm = () => fireEvent.click(screen.getByText('Lưu mục tiêu'));
  fireEvent.input(protein, { target: { value: '' } });
  fireEvent.input(fat, { target: { value: '60' } });
  confirm();
  expect(protein).toHaveFocus();
  expect(screen.getByText(/Nhập đủ cả ba/)).toBeVisible();
  fireEvent.input(protein, { target: { value: '0,01' } });
  expect(screen.getByText(/Vượt 0,01%/)).toBeVisible();
  confirm();
  expect(screen.getByRole('alert')).toHaveTextContent(/100%/);
  expect(save).not.toHaveBeenCalled();
  fireEvent.input(fat, { target: { value: '59.99' } });
  confirm();
  expect(save).toHaveBeenCalledTimes(1);
});
