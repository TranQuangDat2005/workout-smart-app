import ValidatedForm from '../../components/ValidatedForm';
import { connectCustom, customConnections, disconnectCustom } from '../../account/customAI';
import CustomProviderFields from './CustomProviderFields';
import { useState } from 'react';
import { getAccountEmail, getWebAssistant } from '../../account/storage';
import { hasTemporaryKey, readAiKey, saveAiKey } from '../../account/aiKeys';
import MaterialIcon from '../../components/MaterialIcon';

export default function ConnectProvider({
  preferred,
  onSelect,
  onClose,
}: {
  preferred?: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const email = getAccountEmail();
  const services = (getWebAssistant()?.providers ?? []).filter(
    (p) => hasTemporaryKey(email, p.id) || !readAiKey(email, p.id),
  );
  const connections = customConnections(email);
  const [providerId, setProviderId] = useState(
    [...services, ...connections].find((p) => p.id === preferred)?.id ??
      services[0]?.id ??
      'custom',
  );
  const [error, setError] = useState('');
  const selected = services.find((p) => p.id === providerId);
  const existing = connections.find((c) => c.id === providerId);
  const custom = providerId === 'custom' || !!existing;
  return (
    <ValidatedForm
      className="connect-provider"
      aria-label="Kết nối AI"
      onSubmit={(event) => {
        event.preventDefault();
        if (!selected && !custom) return;
        const input = event.currentTarget.elements.namedItem('key') as HTMLInputElement;
        try {
          if (custom) {
            const data = new FormData(event.currentTarget);
            onSelect(
              connectCustom(
                email,
                String(data.get('endpoint')),
                String(data.get('model')),
                input.value.trim(),
              ),
            );
          } else if (selected) {
            saveAiKey(email, selected.id, input.value.trim(), true);
            onSelect(selected.id);
          }
        } catch (caught) {
          setError((caught as Error).message);
        } finally {
          input.value = '';
        }
      }}
    >
      <div>
        <strong>Kết nối AI</strong>
        <button
          title="Đóng"
          aria-label="Đóng kết nối"
          className="secondary"
          type="button"
          onClick={onClose}
        >
          <MaterialIcon name="close" />
        </button>
      </div>
      <label>
        Nhà cung cấp và mô hình
        <select
          value={providerId}
          onChange={(event) => {
            setProviderId(event.target.value);
            setError('');
          }}
        >
          {services.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.model}
            </option>
          ))}
          {connections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.model}
            </option>
          ))}
          <option value="custom">＋ API tương thích OpenAI / OpenAPI</option>
        </select>
      </label>
      {custom && <CustomProviderFields key={providerId} initial={existing} />}
      {selected && (
        <label>
          Khóa API {selected.name}
          <input
            key={providerId}
            type="password"
            required
            name="key" data-api-key=""
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            maxLength={512}
            placeholder="Dán khóa của bạn tại đây"
          />
        </label>
      )}
      {!custom && (
        <small>
          Khóa chỉ được giữ đến khi tải lại hoặc đóng trang. Khi gửi, {selected?.name} sẽ nhận câu
          hỏi và có thể tính phí.
        </small>
      )}
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
      <button className="primary" disabled={!selected && !custom}>
        {custom ? 'Kết nối và chọn mô hình' : 'Dùng ' + selected?.name + ' cho phiên này'}
      </button>
      {existing && (
        <button
          className="secondary"
          type="button"
          onClick={() => {
            disconnectCustom(email, existing.id);
            onSelect('');
          }}
        >
          Gỡ kết nối này
        </button>
      )}
    </ValidatedForm>
  );
}
