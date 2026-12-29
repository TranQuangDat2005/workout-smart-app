import { useId, useState } from 'react';

export default function PasswordField({ register }: { register: boolean }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id}>Mật khẩu</label>
      <div className="password-entry">
        <input
          id={id}
          name="password"
          type={visible ? 'text' : 'password'}
          required
          minLength={12}
          maxLength={256}
          autoComplete={register ? 'new-password' : 'current-password'}
          spellCheck={false}
          aria-describedby={register ? id + '-help' : undefined}
        />
        <button
          className="reveal"
          type="button"
          aria-controls={id}
          aria-pressed={visible}
          aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          onClick={() => setVisible(!visible)}
        >
          {visible ? 'Ẩn' : 'Hiện'}
        </button>
      </div>
      {register && <small id={id + '-help'}>Dùng 12–256 ký tự, không chỉ gồm khoảng trắng.</small>}
    </div>
  );
}
