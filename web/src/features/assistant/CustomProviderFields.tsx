import { useState } from 'react';
import { completionUrl, importOpenApi } from '../../account/customAI';

export default function CustomProviderFields({
  initial,
}: {
  initial?: { url: string; model: string };
}) {
  const [url, setUrl] = useState(initial?.url ?? '');
  const [model, setModel] = useState(initial?.model ?? '');
  const [error, setError] = useState('');
  let destination = '';
  if (url)
    try {
      destination = completionUrl(url);
    } catch {
      destination = '';
    }
  return (
    <>
      <label>
        URL gốc hoặc Chat Completions
        <input
          type="url"
          required
          autoComplete="off"
          name="endpoint" maxLength={500}
          placeholder="https://api.example.com/v1"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError('');
          }}
        />
      </label>
      <label>
        Mã mô hình
        <input
          required
          maxLength={150}
          name="model"
          value={model}
          placeholder="Tên model do dịch vụ cung cấp"
          onChange={(e) => setModel(e.target.value)}
        />
      </label>
      <label className="openapi-file">
        ↑ Nhập từ tệp OpenAPI 3 (.json)
        <input
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = '';
            try {
              if (file.size > 2000000) throw Error('Tệp OpenAPI vượt quá 2 MB.');
              const next = importOpenApi(await file.text());
              setUrl(next.url);
              setModel(next.model);
              setError('');
            } catch (err) {
              setError(
                err instanceof SyntaxError ? 'Tệp JSON không hợp lệ.' : (err as Error).message,
              );
            }
          }}
        />
      </label>
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
      {destination && (
        <small className="custom-destination">
          Địa chỉ nhận khóa và câu hỏi <strong>{destination}</strong>
        </small>
      )}
      <label>
        Khóa API riêng
        <input
          key={url}
          required
          type="password"
          name="key" data-api-key=""
          autoComplete="off"
          spellCheck={false}
          maxLength={512}
          placeholder="Dán khóa dành cho dịch vụ này"
        />
      </label>
      <small>
        Kiểm tra tên miền trước khi nhập khóa. Dùng Bearer và Chat Completions. Chỉ lưu trong phiên này.
      </small>
    </>
  );
}
