import { request } from '../account/storage';
import { useState } from 'react';
import ValidatedForm from '../components/ValidatedForm';
import Icon from '../components/MaterialIcon';
import type { Report, Article, Save } from './types';

export default function Knowledge({
  data,
  save,
  busy,
}: {
  data: Report;
  save: Save;
  busy: boolean;
}) {
  const [edit, set] = useState<Article>();
  const [search, query] = useState('');
  const { coach, articles } = data;
  const results = articles.filter((a) =>
    a.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <div className="ws-columns">
      <article>
        <div className="saas-heading">
          <h2>Tài liệu tham khảo</h2>
          {!edit && (
            <button
              className="accent"
              onClick={() => set({ title: '', id: '', content: '', enabled: true })}
            >
              <Icon name="add" />
              Thêm tài liệu
            </button>
          )}
        </div>
        {edit ? (
          <ValidatedForm
            onSubmit={async () => {
              if (await save({ ...edit, action: 'article' })) set(undefined);
            }}
          >
            <label>
              Tiêu đề
              <input
                required
                maxLength={100}
                autoFocus
                value={edit.title}
                onChange={(e) => set({ ...edit, title: e.target.value })}
              />
            </label>
            <label>
              Nội dung
              <textarea
                required
                rows={9}
                maxLength={6000}
                placeholder="Mỗi đoạn một chủ đề. Ngăn cách các đoạn bằng một dòng trống."
                value={edit.content}
                onChange={(e) => set({ ...edit, content: e.target.value })}
              />
            </label>
            <small>
              {edit.content.length}/6000 · Chỉ dùng tài liệu được phép chia sẻ với mọi thành viên và
              nhà cung cấp AI. Không nhập dữ liệu cá nhân.
            </small>
            <label className="saas-check">
              <input
                type="checkbox"
                checked={edit.enabled}
                onChange={(e) => set({ ...edit, enabled: e.target.checked })}
              />
              Cho AI tra cứu
            </label>
            <div className="saas-heading">
              <button type="button" onClick={() => set(undefined)}>
                Hủy
              </button>
              <button className="accent" disabled={busy}>
                Lưu tài liệu
              </button>
            </div>
          </ValidatedForm>
        ) : (
          <>
            <p>
              RAG tìm tối đa 3 đoạn liên quan theo từ khóa tiếng Việt rồi gửi kèm câu hỏi cho model.
            </p>
            <Lookup key={data.policy.revision} />
            {articles.length > 0 && (
              <input
                type="search"
                placeholder="Tìm theo tiêu đề"
                aria-label="Tìm tài liệu"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
            )}
            {!results.length && (
              <div className="ws-empty">
                <Icon name="inventory_2" />
                <strong>{articles.length ? 'Không có kết quả' : 'Chưa có tài liệu'}</strong>
                <p>
                  {articles.length
                    ? 'Thử từ khóa ngắn hơn.'
                    : 'Thêm giáo án hoặc hướng dẫn đã kiểm duyệt để AI có thể trích nguồn.'}
                </p>
              </div>
            )}
            {results.map((d) => (
              <div className="ws-item" key={d.id}>
                <div>
                  <strong>{d.title}</strong>
                  <small>
                    {d.enabled ? 'Cho phép tra cứu' : 'Tạm ẩn'} · {d.content.length} ký tự
                  </small>
                </div>
                <button onClick={() => set(d)}>Sửa</button>
                <button
                  aria-label={'Xóa ' + d.title}
                  disabled={busy}
                  className="warn"
                  onClick={() => {
                    if (confirm('Xóa tài liệu “' + d.title + '”?'))
                      void save({ action: 'removeArticle', id: d.id });
                  }}
                >
                  <Icon name="delete" />
                </button>
              </div>
            ))}
          </>
        )}
      </article>
      <article>
        <h2>Trợ lý của bạn</h2>
        <ValidatedForm
          key={JSON.stringify(coach)}
          onSubmit={(e) => {
            const f = new FormData(e.currentTarget);
            void save({
              action: 'coach',
              brand: f.get('brand'),
              prompt: f.get('prompt'),
              enabled: f.has('enabled'),
            });
          }}
        >
          <label>
            Tên trợ lý
            <input name="brand" required maxLength={64} defaultValue={coach.brand} />
          </label>
          <label>
            Hướng dẫn cho AI
            <textarea
              name="prompt"
              rows={5}
              maxLength={2400}
              defaultValue={coach.prompt}
              placeholder="Ví dụ, trả lời bằng tiếng Việt, giải thích thuật ngữ và ưu tiên bài tập có sẵn."
            />
          </label>
          <small>
            Áp dụng cho mọi gói. Người dùng vẫn phải xác nhận trước khi AI thay đổi dữ liệu.
          </small>
          <label className="saas-check">
            <input type="checkbox" name="enabled" defaultChecked={coach.enabled} />
            Bật tra cứu tài liệu
          </label>
          <button className="accent" disabled={busy}>
            Lưu trợ lý
          </button>
        </ValidatedForm>
      </article>
    </div>
  );
}

function Lookup() {
  const [hits, result] = useState<{ title: string; text: string }[]>();
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  return (
    <details className="ws-lookup">
      <summary>Thử tra cứu không tốn lượt AI</summary>
      <ValidatedForm
        onSubmit={async (e) => {
          const question = new FormData(e.currentTarget).get('q');
          wait(true);
          fail('');
          try {
            result(
              await request<{ title: string; text: string }[]>('admin', {
                action: 'retrieve',
                question,
              }),
            );
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Câu hỏi thử
          <input name="q" required maxLength={500} placeholder="Ví dụ, tìm bài tập cơ lưng" />
        </label>
        <button disabled={busy}>Tra cứu</button>
      </ValidatedForm>
      {error && <p role="alert">{error}</p>}
      {hits && (
        <div aria-live="polite">
          {!hits.length ? (
            <p>Chưa tìm thấy đoạn phù hợp trong tài liệu đã bật.</p>
          ) : (
            hits.map((d, i) => (
              <section key={i}>
                <strong>{d.title}</strong>
                <p>{d.text}</p>
              </section>
            ))
          )}
        </div>
      )}
    </details>
  );
}
