import { useChatViewport } from '../../useChatViewport';
import ChangeReview from './ChangeReview';
import AssistantMarkdown from './AssistantMarkdown';
import CoachAccess from './CoachAccess';
import { buildRequest, type Scope } from './coachContext';
import { commitEdit, readReply, type CoachEdit } from './coachEdit';
import ConnectProvider from './ConnectProvider';
import MaterialIcon from '../../components/MaterialIcon';
import { useLayoutEffect, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  archiveAssistantThread,
  AssistantThread,
  cancelRemoteAssistant,
  confirmNativeProposal,
  createAssistantThread,
  deleteAssistantThread,
  isNativeAssistant,
  listAssistantThreads,
  listLlmProviders,
  LlmProvider,
  loadAssistantThread,
  NativeProposal,
  recordAssistantExchange,
  rejectNativeProposal,
  renameAssistantThread,
  selectLlmModel,
  startRemoteAssistantV2,
} from '../../desktop/assistant';
import { getProfile, ProfileInput, saveProfile } from '../../desktop/profile';
import { answerLocally, AssistantReply } from '../../domain/assistant';
import { Exercise, ResolvedDay, ScheduleState } from '../../domain/schedule';
import {
  askWebAssistant,
  getAccountEmail,
  managedAI,
  updateManagedStatus,
  getWebAssistant,
  getWebAssistantProviders,
} from '../../account/storage';
import { hasTemporaryKey, aiKeyVersion, subscribeAiKeys } from '../../account/aiKeys';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  source?: string;
}

export default function AssistantPanel({
  open = true,
  day,
  schedule,
  onScheduleSaved,
  onBatchScheduleSaved,
  onNutritionSaved,
  profile,
  onProfileSaved,
  onClose,
  onOpenSettings,
  exerciseLibrary,
  onApplyPlan,
}: {
  open?: boolean;
  day?: ResolvedDay;
  schedule?: ScheduleState;
  onBatchScheduleSaved?: (schedule: ScheduleState) => void;
  onScheduleSaved?: (schedule: ScheduleState) => Promise<void>;
  onNutritionSaved?: () => void;
  profile: ProfileInput;
  onProfileSaved: (profile: ProfileInput) => void;
  onClose: () => void;
  onOpenSettings: () => void;
  exerciseLibrary?: Exercise[];
  onApplyPlan?: (exerciseIds: string[]) => Promise<void>;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const native = isNativeAssistant();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [providers, setProviders] = useState<LlmProvider[]>([]);
  const [threads, setThreads] = useState<AssistantThread[]>([]);
  const [threadId, setThreadId] = useState('');
  const [providerId, setProviderId] = useState('');
  const [modelId, setModelId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState<AssistantReply>();
  const [nativeProposal, setNativeProposal] = useState<NativeProposal>();
  const [busy, setBusy] = useState(false);
  const [cancellationId, setCancellationId] = useState<string>();
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);
  const [scopes, setScopes] = useState<Scope[]>([]);
  const [pending, setPending] = useState<CoachEdit>();
  const [weeklySetup, setWeeklySetup] = useState(false);
  function prepareWeek() {
    if (!exerciseLibrary?.some((item) => !item.archivedAt)) {
      setError('Hãy thêm bài tập vào kho trước khi lên lịch tuần.');
      return;
    }
    setError('');
    setPrompt(
      (current) =>
        current.trim() ||
        'Lập lịch tập cả tuần dựa trên hồ sơ và kho bài tập của tôi. Sắp xếp cả ngày nghỉ.',
    );
    setScopes(['profile', 'schedule', 'library']);
    setWeeklySetup(true);
  }
  const [planDraft, setPlanDraft] = useState<string[]>([]);
  // Re-read providers when the user saves or removes a key in Settings.
  useSyncExternalStore(subscribeAiKeys, aiKeyVersion);
  const hosted = native ? undefined : managedAI();
  const [webProviderId, setWebProviderId] = useState(hosted?.providers[0]?.id ?? '');
  const [, refreshStatus] = useState(0);
  const [offlineChoice, chooseOffline] = useState(false);
  const hostedId = hosted?.providers[0]?.id ?? '';
  useEffect(() => {
    if (!open || !hosted) return;
    let mounted = true;
    void updateManagedStatus()
      .then(() => {
        if (mounted) refreshStatus((v) => v + 1);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [open, hosted]);
  useEffect(() => {
    if (hosted && !offlineChoice && hostedId !== webProviderId && !hosted.providers.some(p=>p.id===webProviderId)) {
      setWebProviderId(hostedId);
      setWeeklySetup(false);
      setScopes([]);
      setPending(undefined);
    }
  }, [hosted, hostedId, webProviderId, offlineChoice]);
  const webProviders = native ? [] : getWebAssistantProviders();
  const [connecting, setConnecting] = useState(false);
  const canConnect = !hosted && !native && !!getWebAssistant();
  const remoteWeb = webProviders.find((provider) => provider.id === webProviderId);
  const coachEnabled = !!(remoteWeb && schedule && onScheduleSaved && onNutritionSaved);
  useEffect(() => {
    if (!coachEnabled) {
      setScopes((current) => (current.length ? [] : current));
      setPending(undefined);
    }
  }, [coachEnabled]);
  function switchProvider(id: string) {
    chooseOffline(!id);
    setWebProviderId(id);
    setWeeklySetup(false);
    setScopes([]);
    setPending(undefined);
  }
  async function confirmEdit() {
    if (!pending || busy || !coachEnabled || !schedule || !onScheduleSaved || !onNutritionSaved)
      return;
    setBusy(true);
    setError('');
    try {
      await commitEdit(
        pending,
        { profile, schedule },
        {
          saveSchedule: onScheduleSaved,
          scheduleSaved: onBatchScheduleSaved,
          profileSaved: onProfileSaved,
          nutritionSaved: onNutritionSaved,
        },
      );
      setMessages((previous) => [
        ...previous,
        {
          role: 'assistant',
          source: 'WorkoutSmart',
          content: 'Đã lưu: ' + pending.title + ' — ' + pending.after,
        },
      ]);
      setPending(undefined);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const messagesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const log = messagesRef.current;
    if (log) {
      log.scrollTop = log.scrollHeight;
      const review = log.querySelector('.coach-preview');
      if (review && pending?.rows)
        log.scrollTop -= Math.max(
          0,
          log.getBoundingClientRect().top - review.getBoundingClientRect().top + 10,
        );
    }
  }, [messages, open, busy, pending]);
  const available = useMemo(
    () => providers.filter((provider) => provider.enabled && provider.configured),
    [providers],
  );
  const selected = available.find((provider) => provider.id === providerId);
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = field.scrollHeight + 'px';
  }, [prompt, open, connecting]);
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    if (window.matchMedia?.('(pointer: coarse)').matches) closeRef.current?.focus();
    else input.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing) {
        if (connecting) setConnecting(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onClose, open, connecting]);
  useEffect(() => {
    if (!native || !open) return;
    let active = true;
    if (threadId) {
      listLlmProviders()
        .then((items) => {
          if (active) setProviders(items);
        })
        .catch((caught: Error) => setError(caught.message));
      return () => {
        active = false;
      };
    }
    Promise.all([listLlmProviders(), listAssistantThreads()])
      .then(async ([items, existing]) => {
        if (!active) return;
        setProviders(items);
        const initial =
          items.find((item) => item.isDefault && item.enabled && item.configured) ??
          items.find((item) => item.enabled && item.configured);
        if (initial) {
          setProviderId(initial.id);
          setModelId(initial.selectedModelId ?? '');
        }
        const detail = existing[0]
          ? await loadAssistantThread(existing[0].id)
          : await createAssistantThread();
        if (!active) return;
        setThreads(existing[0] ? existing : [detail]);
        setThreadId(detail.id);
        setMessages(detail.messages.map(({ role, content }) => ({ role, content })));
      })
      .catch((caught: Error) => setError(caught.message));
    return () => {
      active = false;
    };
  }, [native, open, threadId]);
  useEffect(() => {
    if (selected && !selected.models.some((model) => model.modelId === modelId))
      setModelId(selected.selectedModelId ?? selected.models[0]?.modelId ?? '');
  }, [selected, modelId]);
  async function refreshThreads() {
    if (native) setThreads(await listAssistantThreads());
  }
  async function openThread(id: string) {
    if (!native) return;
    const detail = await loadAssistantThread(id);
    setThreadId(id);
    setPlanDraft([]);
    setMessages(detail.messages.map(({ role, content }) => ({ role, content })));
    setNativeProposal(undefined);
    setReply(undefined);
  }
  async function newThread() {
    try {
      const detail = await createAssistantThread();
      await refreshThreads();
      setThreadId(detail.id);
      setPlanDraft([]);
      setMessages([]);
      setNativeProposal(undefined);
      setReply(undefined);
    } catch (caught) {
      setError((caught as Error).message);
    }
  }
  async function renameThread() {
    const current = threads.find((thread) => thread.id === threadId);
    if (!current) return;
    const value = window.prompt('Tên cuộc trò chuyện', current.title)?.trim();
    if (value === undefined) return;
    if (!value) {
      setError('Tên cuộc trò chuyện không được để trống.');
      return;
    }
    setError('');
    try {
      await renameAssistantThread(threadId, value);
      await refreshThreads();
    } catch (caught) {
      setError((caught as Error).message);
    }
  }
  async function removeThread(kind: 'archive' | 'delete') {
    if (!threadId || busy) return;
    if (kind === 'delete' && !window.confirm('Xóa vĩnh viễn thread này?')) return;
    try {
      if (kind === 'archive') await archiveAssistantThread(threadId);
      else await deleteAssistantThread(threadId);
      const remaining = await listAssistantThreads();
      setThreads(remaining);
      if (remaining[0]) await openThread(remaining[0].id);
      else await newThread();
    } catch (caught) {
      setError((caught as Error).message);
    }
  }
  async function ask(value: string) {
    const question = value.trim();
    if (!question || busy) return;
    setWeeklySetup(false);
    setPending(undefined);
    setPlanDraft([]);
    input.current?.focus();
    setBusy(true);
    setPrompt('');
    setApplied(false);
    setError('');
    setReply(undefined);
    setNativeProposal(undefined);
    setMessages((current) => [...current, { role: 'user', content: question }]);
    let activeThread = threadId;
    try {
      if (remoteWeb) {
        const request =
          coachEnabled && schedule && scopes.length
            ? await buildRequest(question, { profile, schedule }, scopes)
            : undefined;
        const response = await askWebAssistant(remoteWeb.id, request?.prompt ?? question);
        const result = request
          ? readReply(response.text, request.snapshot)
          : { text: response.text, edit: undefined };
        if ('invalid' in result && result.invalid) setPrompt((draft) => draft || question);
        setPending(result.edit);
        setMessages((current) => [
          ...current,
          { role: 'assistant', content: result.text, source: remoteWeb.name },
        ]);
        return;
      }
      if (native && !activeThread) {
        const created = await createAssistantThread();
        activeThread = created.id;
        setThreadId(activeThread);
      }
      if (!native || !selected) {
        const next: AssistantReply =
          day && /hôm nay.*tập gì|lịch tập hôm nay/i.test(question)
            ? {
                text: day.exercises.length
                  ? [
                      day.title,
                      ...day.exercises.map(
                        (item, index) =>
                          index +
                          1 +
                          '. ' +
                          (exerciseLibrary?.find((e) => e.id === item.exerciseId)?.name ??
                            item.exerciseId) +
                          ' · ' +
                          item.sets +
                          ' hiệp × ' +
                          (item.reps ? item.reps + ' lần' : item.durationSeconds + ' giây'),
                      ),
                    ].join('\n')
                  : 'Hôm nay chưa có bài tập trong lịch.',
              }
            : answerLocally(question, profile);
        if (native) {
          const detail = await recordAssistantExchange(activeThread, question, next.text);
          setMessages(detail.messages.map(({ role, content }) => ({ role, content })));
          await refreshThreads();
        } else setMessages((current) => [...current, { role: 'assistant', content: next.text }]);
        setReply(next);
        setNativeProposal(undefined);
        return;
      }
      const cancelId = crypto.randomUUID();
      setCancellationId(cancelId);
      setBusy(true);
      const response = await startRemoteAssistantV2(
        activeThread,
        question,
        cancelId,
        selected.id,
        modelId || selected.selectedModelId,
      );
      const detail = await loadAssistantThread(activeThread);
      setMessages(detail.messages.map(({ role, content }) => ({ role, content })));
      await refreshThreads();
      setNativeProposal(response.proposal);
      setReply(undefined);
    } catch (caught) {
      setError((caught as Error).message);
      if (hosted)
        void updateManagedStatus()
          .then(() => refreshStatus((v) => v + 1))
          .catch(() => {});
      setPrompt(question);
      setMessages((current) =>
        current.filter(
          (message, index) =>
            index !== current.length - 1 || message.role !== 'user' || message.content !== question,
        ),
      );
    } finally {
      setBusy(false);
      setCancellationId(undefined);
    }
  }
  async function apply() {
    try {
      if (nativeProposal) {
        await confirmNativeProposal(nativeProposal);
        const saved = await getProfile();
        if (saved) onProfileSaved(saved);
      } else if (reply?.proposal) {
        const saved = await saveProfile({
          ...profile,
          calorieStrategy: 'custom',
          customCalorieAdjustment: reply.proposal.adjustment,
        });
        onProfileSaved(saved);
      }
      setApplied(true);
    } catch (caught) {
      setError((caught as Error).message);
    }
  }
  async function reject() {
    if (nativeProposal) await rejectNativeProposal(nativeProposal.id);
    setNativeProposal(undefined);
    setReply(undefined);
  }
  function draftLibraryPlan() {
    const candidates = (exerciseLibrary ?? []).filter(
      (item) => !item.archivedAt && !day?.exercises.some((entry) => entry.exerciseId === item.id),
    );
    const chosen = candidates
      .filter(
        (item, index, array) =>
          array.findIndex((value) => value.muscleGroup === item.muscleGroup) === index,
      )
      .slice(0, 4);
    if (!chosen.length) {
      setError('Không còn bài mới để thêm vào lịch hôm nay.');
      return;
    }
    setPlanDraft(chosen.map((item) => item.id));
    setMessages((current) => [
      ...current,
      {
        role: 'assistant',
        content: `Gợi ý từ kho bài tập: ${chosen.map((item) => item.name).join(', ')}.`,
      },
    ]);
  }
  async function applyPlan() {
    if (busy) return;
    setBusy(true);
    try {
      if (onApplyPlan) await onApplyPlan(planDraft);
      setPlanDraft([]);
      setApplied(true);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const proposal = nativeProposal
    ? {
        adjustment: nativeProposal.adjustmentKcal,
        before: nativeProposal.before,
        reason: nativeProposal.reason,
      }
    : reply?.proposal;
  async function chooseModel(value: string) {
    setModelId(value);
    if (selected && native)
      try {
        await selectLlmModel(selected.id, value);
        setProviders(await listLlmProviders());
      } catch (caught) {
        setError((caught as Error).message);
      }
  }
  useChatViewport(open);
  if (!open) return null;
  return (
    <aside className="assistant-panel" aria-label="Trợ lý AI">
      <header className="assistant-panel-header">
        <h2>
          <MaterialIcon name="auto_awesome" /> <span title={hosted?.brand}>{hosted?.brand||'WorkoutSmart AI'}</span>
        </h2>
        <div className="assistant-panel-tools">
          {!native && messages.length > 0 && (
            <button
              type="button"
              aria-label="Cuộc trò chuyện mới"
              title="Cuộc trò chuyện mới"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setPending(undefined);
                setScopes([]);
                setWeeklySetup(false);
                setMessages([]);
                setReply(undefined);
                setError('');
                setApplied(false);
                setPlanDraft([]);
                input.current?.focus();
              }}
            >
              <MaterialIcon name="add" />
            </button>
          )}
          <button
            className="secondary"
            aria-label="Cài đặt"
            title="Cài đặt AI"
            onClick={onOpenSettings}
          >
            <MaterialIcon name="settings" />
          </button>
          <button ref={closeRef} className="secondary" aria-label="Đóng trợ lý" onClick={onClose}>
            <MaterialIcon name="close" />
          </button>
        </div>
      </header>
      {native && (
        <div className="assistant-model-bar">
          <label>
            Thread
            <select
              disabled={busy}
              aria-label="Chọn thread"
              value={threadId}
              onChange={(event) => void openThread(event.target.value)}
            >
              {threads.map((thread) => (
                <option key={thread.id} value={thread.id}>
                  {thread.title}
                </option>
              ))}
            </select>
          </label>
          <div className="provider-actions">
            <button
              className="secondary"
              onClick={() => void newThread()}
              disabled={busy}
              aria-label="Tạo thread mới"
            >
              ＋
            </button>
            <button className="secondary" onClick={renameThread} disabled={!threadId}>
              Đổi tên
            </button>
            <button
              className="secondary"
              onClick={() => void removeThread('archive')}
              disabled={!threadId || busy}
            >
              Lưu trữ
            </button>
            <button
              className="danger"
              onClick={() => void removeThread('delete')}
              disabled={!threadId || busy}
            >
              Xóa
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
          {!connecting && remoteWeb && hasTemporaryKey(getAccountEmail(), remoteWeb.id) && (
            <button type="button" className="secondary" onClick={() => setConnecting(true)}>
              Nhập lại khóa
            </button>
          )}
        </p>
      )}
      <div
        ref={messagesRef}
        className="assistant-panel-messages"
        role="log"
        aria-label="Tin nhắn trợ lý"
      >
        {messages.length === 0 && (
          <div className="assistant-empty">
            <span className="coach-mark">
              <MaterialIcon name="auto_awesome" />
            </span>
            <strong>Tôi có thể giúp gì?</strong>
            <p>
              {coachEnabled
                ? scopes.length
                  ? 'Mô tả điều bạn muốn sửa. Bạn sẽ xem lại trước khi lưu.'
                  : 'Chọn Dữ liệu bên dưới để hỏi về bạn hoặc chỉnh sửa trong ứng dụng.'
                : 'Chọn một gợi ý hoặc viết câu hỏi của bạn.'}
            </p>
            <div className="starter-list">
              {coachEnabled && (
                <button type="button" onClick={prepareWeek} disabled={busy}>
                  <MaterialIcon name="calendar_month" />
                  Lên lịch cả tuần
                  <MaterialIcon name="chevron_right" />
                </button>
              )}
              {coachEnabled && scopes.length > 0 && (
                <button
                  type="button"
                  disabled={!!prompt.trim()}
                  onClick={() => {
                    setPrompt(
                      scopes.includes('schedule')
                        ? 'Đổi số hiệp của bài đầu tiên hôm nay thành 4'
                        : scopes.includes('profile')
                          ? 'Cập nhật cân nặng của tôi thành '
                          : scopes.includes('library')
                            ? 'Thêm bài tập mới vào kho: '
                            : 'Đặt tỷ lệ đạm, carb và béo lần lượt là ',
                    );
                    input.current?.focus();
                  }}
                >
                  <MaterialIcon name="edit" />
                  Soạn yêu cầu chỉnh sửa
                  <MaterialIcon name="chevron_right" />
                </button>
              )}
              {day && !remoteWeb && !selected && (
                <button
                  type="button"
                  disabled={!!prompt.trim()}
                  onClick={() => void ask('Hôm nay tập gì?')}
                >
                  <MaterialIcon name="calendar_month" />
                  Hôm nay tập gì?
                  <MaterialIcon name="chevron_right" />
                </button>
              )}
              <button
                type="button"
                disabled={!!prompt.trim()}
                onClick={() =>
                  void ask(
                    remoteWeb || selected
                      ? 'TDEE là gì và cách tính thế nào?'
                      : 'Tính TDEE của tôi',
                  )
                }
              >
                <MaterialIcon name="bolt" />
                {remoteWeb || selected ? 'Cách tính TDEE' : 'Tính TDEE của tôi'}
                <MaterialIcon name="chevron_right" />
              </button>
              {!remoteWeb && exerciseLibrary?.length && (!day || day.source === 'default') ? (
                <button type="button" disabled={!!prompt.trim()} onClick={draftLibraryPlan}>
                  <MaterialIcon name="fitness_center" />
                  Lên buổi tập từ kho bài
                  <MaterialIcon name="chevron_right" />
                </button>
              ) : null}
            </div>
          </div>
        )}
        {messages.map((message, index) => (
          <article className={`message ${message.role}`} key={`${message.role}-${index}`}>
            <strong>{message.role === 'user' ? 'Bạn' : (message.source ?? 'Trợ lý')}</strong>
            {message.role === 'assistant' ? (
              <AssistantMarkdown text={message.content} />
            ) : (
              <p>{message.content}</p>
            )}
          </article>
        ))}
        {pending && coachEnabled && (
          <section className="coach-preview" aria-label="Xem trước thay đổi">
            <small>Chờ xác nhận</small>
            <h3>{pending.title}</h3>
            <ChangeReview edit={pending} />
            <div className="review-actions">
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => void confirmEdit()}
              >
                {busy ? 'Đang lưu…' : pending.rows ? 'Xác nhận tất cả' : 'Xác nhận lưu'}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setPending(undefined);
                  setError('');
                  setMessages((current) => [
                    ...current,
                    {
                      role: 'assistant',
                      source: 'WorkoutSmart',
                      content: 'Đã hủy. Dữ liệu vẫn giữ nguyên.',
                    },
                  ]);
                }}
              >
                Hủy
              </button>
            </div>
          </section>
        )}
        {busy && !pending && (
          <p className="typing" role="status">
            Đang trả lời…
          </p>
        )}
      </div>
      {planDraft.length > 0 && !applied && (
        <section className="proposal assistant-panel-proposal">
          <h3>Bài tập đề xuất</h3>
          <p>
            {planDraft
              .map((id) => exerciseLibrary?.find((item) => item.id === id)?.name)
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className="muted">
            Khi xác nhận, các bài sẽ được thêm vào lịch tuần mặc định cho thứ này.
          </p>
          <div className="assistant-proposal-actions">
            <button className="primary" disabled={busy} onClick={applyPlan}>
              Xác nhận thêm vào lịch
            </button>
            <button className="secondary" disabled={busy} onClick={() => setPlanDraft([])}>
              Bỏ bản nháp
            </button>
          </div>
        </section>
      )}
      {proposal && !applied && (
        <section className="proposal assistant-panel-proposal">
          <h3>Xem trước thay đổi</h3>
          <p>Hiện tại: {proposal.before ?? 'chưa đặt'} kcal</p>
          <p>
            Đề xuất:{' '}
            <strong>
              {proposal.adjustment > 0 ? '+' : ''}
              {proposal.adjustment} kcal/ngày
            </strong>
          </p>
          <p>{proposal.reason}</p>
          <div className="assistant-proposal-actions">
            <button className="primary" onClick={apply}>
              Xác nhận áp dụng
            </button>
            <button className="secondary" onClick={reject}>
              Từ chối
            </button>
          </div>
        </section>
      )}
      {applied && <p className="success">Đã áp dụng sau xác nhận.</p>}

      {connecting && canConnect ? (
        <ConnectProvider
          preferred={webProviderId}
          onClose={() => setConnecting(false)}
          onSelect={(id) => {
            switchProvider(id);
            setError('');
            setConnecting(false);
            requestAnimationFrame(() => input.current?.focus());
          }}
        />
      ) : (
        <form
          className="chat-footer"
          onSubmit={(event) => {
            event.preventDefault();
            void ask(prompt);
          }}
        >
          {coachEnabled && remoteWeb && (
            <CoachAccess
              key={remoteWeb.id}
              weeklySetup={weeklySetup}
              onWeek={messages.length && !pending ? prepareWeek : undefined}
              onSetupDone={() => setWeeklySetup(false)}
              provider={remoteWeb.name}
              busy={busy}
              scopes={scopes}
              onChange={(next) => {
                setScopes(next);
                setPending(undefined);
              }}
            />
          )}
          <div className="chat-input">
            <textarea
              ref={input}
              rows={2}
              aria-label="Tin nhắn cho trợ lý"
              value={prompt}
              readOnly={busy}
              onKeyDown={(event) => {
                if (
                  event.key !== 'Enter' ||
                  event.shiftKey ||
                  event.nativeEvent.isComposing ||
                  event.nativeEvent.keyCode === 229
                )
                  return;
                event.preventDefault();
                if (!event.repeat && !busy && prompt.trim())
                  event.currentTarget.form?.requestSubmit();
              }}
              onChange={(e) => setPrompt(e.target.value)}
              maxLength={4000}
              placeholder={
                coachEnabled && scopes.length ? 'Bạn muốn hỏi hoặc sửa gì?' : 'Hỏi WorkoutSmart…'
              }
            />
            {prompt.length >= 3600 && <small className="muted">{prompt.length}/4000 ký tự</small>}
            <div className="chat-tools">
              {native ? (
                <>
                  <label className="model-pill">
                    <select
                      aria-label="Chọn LLM provider"
                      disabled={busy}
                      value={selected?.id ?? ''}
                      onChange={(e) => {
                        setProviderId(e.target.value);
                        const provider = available.find((item) => item.id === e.target.value);
                        setModelId(provider?.selectedModelId ?? provider?.models[0]?.modelId ?? '');
                        input.current?.focus();
                      }}
                    >
                      <option value="">Ngoại tuyến</option>
                      {available.map((provider) => (
                        <option value={provider.id} key={provider.id}>
                          {provider.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {selected && (
                    <label className="model-pill">
                      <select
                        aria-label="Chọn LLM model"
                        value={modelId}
                        disabled={busy}
                        onChange={(e) => {
                          void chooseModel(e.target.value);
                          input.current?.focus();
                        }}
                      >
                        {selected.models.map((model) => (
                          <option value={model.modelId} key={model.modelId}>
                            {model.displayName}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              ) : webProviders.length ? (
                <label className="model-pill">
                  <MaterialIcon name="auto_awesome" />
                  <span aria-hidden="true">
                    {remoteWeb?.model || remoteWeb?.name || 'Ngoại tuyến'}
                  </span>
                  <MaterialIcon name="chevron_right" />
                  <select
                    className="model-picker"
                    aria-label="Chế độ trả lời"
                    value={remoteWeb?.id ?? ''}
                    disabled={busy}
                    aria-describedby="assistant-provider-note"
                    onChange={(event) => {
                      switchProvider(event.target.value);
                      setError('');
                      input.current?.focus();
                    }}
                  >
                    <option value="">Ngoại tuyến</option>
                    {webProviders.map((provider) => (
                      <option key={provider.id} value={provider.id}>
                        {provider.name}
                        {provider.model ? ' · ' + provider.model : ''}
                      </option>
                    ))}
                  </select>
                </label>
              ) : hosted ? (
                <span className="model-pill">Ngoại tuyến</span>
              ) : (
                <button
                  type="button"
                  className="model-pill connect-button"
                  onClick={() => (canConnect ? setConnecting(true) : onOpenSettings())}
                >
                  <MaterialIcon name="add" />
                  Kết nối AI
                </button>
              )}
              {!!webProviders.length && canConnect && (
                <button
                  type="button"
                  aria-label="Kết nối AI"
                  title="Kết nối AI"
                  className="model-pill connect-button"
                  disabled={busy}
                  onClick={() => setConnecting(true)}
                >
                  <MaterialIcon name="add" />
                </button>
              )}
              {busy && cancellationId ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => cancelRemoteAssistant(cancellationId)}
                >
                  Hủy
                </button>
              ) : (
                <button
                  className="primary chat-send"
                  aria-label="Gửi"
                  title="Gửi (Enter)"
                  disabled={busy || !prompt.trim()}
                >
                  <MaterialIcon name="arrow_upward" />
                </button>
              )}
            </div>
          </div>
          <p className="assistant-privacy" id="assistant-provider-note">
            {remoteWeb
              ? coachEnabled && scopes.length
                ? 'Gửi câu hỏi và ' +
                  scopes.length +
                  ' nhóm dữ liệu đến ' +
                  remoteWeb.name +
                  (remoteWeb.id === 'openrouter' ? ' và dịch vụ chạy mô hình.' : '.')
                : `Khi bấm Gửi, câu hỏi này được gửi đến ${remoteWeb.name}.${remoteWeb.id === 'openrouter' ? ' OpenRouter chuyển tiếp đến dịch vụ chạy mô hình.' : ''}`
              : selected
                ? `${selected.name} · ${modelId}. Chỉ gửi một phần cuộc trò chuyện.`
                : native
                  ? 'Đang dùng trợ lý ngoại tuyến. Bạn có thể thêm nhà cung cấp AI trong Cài đặt.'
                  : webProviders.length
                    ? 'Chỉ xử lý trên thiết bị.'
                    : hosted
                      ? 'Dịch vụ AI chưa sẵn sàng. Bạn vẫn có thể hỏi trợ lý ngoại tuyến.'
                      : 'Đang dùng ngoại tuyến. Kết nối AI để chọn mô hình.'}
          </p>

          {hosted && remoteWeb && (
            <small className="chat-help">
              AI hôm nay · {hosted.used} / {hosted.limit} lượt{hosted.monthly!=null&&<> · Tháng {hosted.usedMonth} / {hosted.monthly}</>}
            </small>
          )}
          <small className="chat-help">
            <kbd>Enter</kbd> gửi <span>·</span> <kbd>Shift + Enter</kbd> xuống dòng
          </small>
        </form>
      )}
    </aside>
  );
}
