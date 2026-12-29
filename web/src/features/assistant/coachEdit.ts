import { writeItems } from '../../account/storage';
import { scheduleDocuments } from '../../desktop/scheduleStore';
import { getDaily025, setTarget025, targetDocuments } from '../../desktop/meal025';
import {
  normalizeProfile,
  profileDocuments,
  saveProfile,
  type ProfileInput,
} from '../../desktop/profile';
import { tdee } from '../../domain/nutrition';
import {
  addExerciseToDay,
  archiveCustomExercise,
  createCustomExercise,
  localDate,
  removePlannedExercise,
  updateCustomExercise,
  updatePlannedExercise,
  VIETNAMESE_WEEKDAYS,
  type PlannedExercise,
  type ScheduleState,
} from '../../domain/schedule';
import type { CoachState, Snapshot, Scope } from './coachContext';

type Change =
  | { kind: 'profile'; value: ProfileInput }
  | { kind: 'schedule'; value: ScheduleState }
  | {
      kind: 'nutrition';
      value: Pick<
        Parameters<typeof setTarget025>[0],
        'pBp' | 'cBp' | 'fBp' | 'tdeeMcal' | 'adjustmentMcal'
      >;
    };
export interface ReviewRow {
  title: string;
  before: string;
  after: string;
  weekday?: number;
  exercises?: string[];
}
export interface CoachEdit {
  snapshot: Snapshot;
  title: string;
  before: string;
  after: string;
  change: Change | { kind: 'batch'; changes: Change[] };
  rows?: ReviewRow[];
}
type Fields = Record<string, unknown>;
function guard(
  ok: unknown,
  message = 'Đề xuất không hợp lệ. Hãy nói rõ thay đổi bạn muốn.',
): asserts ok {
  if (!ok) throw Error(message);
}
function number(value: unknown, min: number, max: number, integer = true) {
  guard(
    typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max &&
      (!integer || Number.isInteger(value)),
  );
  return value;
}
function text(value: unknown, max = 120) {
  guard(
    typeof value === 'string' &&
      value.trim() &&
      value.length <= max &&
      !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value),
  );
  return value.trim();
}
function choice<const T extends string>(value: unknown, allowed: readonly T[]): T {
  guard(typeof value === 'string' && allowed.includes(value as T));
  return value as T;
}
const describe = (p: PlannedExercise) =>
  p.sets +
  ' hiệp × ' +
  (p.reps ? p.reps + ' lần' : p.durationSeconds + ' giây') +
  ' · nghỉ ' +
  p.restSeconds +
  's';
const goals = {
  maintain: 'Duy trì',
  weight_loss: 'Giảm mỡ',
  muscle_gain: 'Tăng cơ',
  endurance: 'Sức bền',
};
const activities = {
  sedentary: 'Ít vận động',
  light: 'Nhẹ',
  moderate: 'Vừa',
  active: 'Nhiều',
  very_active: 'Rất nhiều',
};
const labels = {
  age: 'Tuổi',
  sex: 'Giới tính',
  weightKg: 'Cân nặng (kg)',
  heightCm: 'Chiều cao (cm)',
  activityLevel: 'Vận động',
  goalType: 'Mục tiêu',
};
function profileSummary(profile: ProfileInput, keys: string[]) {
  return keys
    .map((key) => {
      const v =
        key === 'sex'
          ? profile.sex === 'male'
            ? 'Nam'
            : profile.sex === 'female'
              ? 'Nữ'
              : undefined
          : key === 'goalType'
            ? goals[profile.goalType]
            : key === 'activityLevel'
              ? profile.activityLevel && activities[profile.activityLevel]
              : profile[key as keyof typeof labels];
      return labels[key as keyof typeof labels] + ': ' + (v ?? 'Chưa nhập');
    })
    .join(' · ');
}
function proposal(snapshot: Snapshot, raw: unknown): CoachEdit {
  guard(raw && typeof raw === 'object' && !Array.isArray(raw));
  const fields = raw as Fields;
  const op = text(fields.op);
  const keys = Object.keys(fields).filter((k) => k !== 'op');
  const { profile, schedule } = snapshot;
  const requireScope = (scope: Scope) =>
    guard(
      snapshot.scopes.includes(scope),
      'AI đề xuất sửa ngoài nhóm dữ liệu đã chọn. Chưa có thay đổi.',
    );
  function check(scope: Scope, allowed: string[]) {
    requireScope(scope);
    guard(keys.length && keys.every((k) => allowed.includes(k)));
  }
  if (op === 'week') {
    check('schedule', ['days']);
    requireScope('library');
    return weekProposal(snapshot, fields.days);
  }
  if (op === 'batch') {
    guard(keys.length === 1 && keys[0] === 'changes');
    return batchProposal(snapshot, fields.changes);
  }
  if (op === 'profile') {
    check('profile', Object.keys(labels));
    const next = { ...profile };
    if ('weightKg' in fields) next.weightKg = number(fields.weightKg, 20, 500, false);
    if ('heightCm' in fields) next.heightCm = number(fields.heightCm, 100, 250, false);
    if ('age' in fields) next.age = number(fields.age, 10, 120);
    if ('sex' in fields) next.sex = choice(fields.sex, ['male', 'female']);
    if ('activityLevel' in fields)
      next.activityLevel = choice(fields.activityLevel, [
        'sedentary',
        'light',
        'moderate',
        'active',
        'very_active',
      ]);
    if ('goalType' in fields)
      next.goalType = choice(fields.goalType, [
        'maintain',
        'weight_loss',
        'muscle_gain',
        'endurance',
      ]);
    return {
      snapshot,
      title: 'Cập nhật hồ sơ',
      before: profileSummary(profile, keys),
      after: profileSummary(next, keys),
      change: { kind: 'profile', value: normalizeProfile(next) },
    };
  }
  if (op === 'target') {
    check('nutrition', ['adjustmentKcal', 'proteinPct', 'carbPct', 'fatPct']);
    guard(snapshot.daily);
    const prior = snapshot.daily.target;
    const hasMacros = keys.some((k) => k !== 'adjustmentKcal');
    const bp = (field: string, previous?: number) =>
      hasMacros ? number(fields[field], 0, 100) * 100 : previous;
    const pBp = bp('proteinPct', prior?.pBp),
      cBp = bp('carbPct', prior?.cBp),
      fBp = bp('fatPct', prior?.fBp);
    guard(
      pBp !== undefined && cBp !== undefined && fBp !== undefined && pBp + cBp + fBp === 10000,
      'Cần tỷ lệ đạm, carb và béo có tổng 100%.',
    );
    const adjustment =
      'adjustmentKcal' in fields
        ? number(fields.adjustmentKcal, -1000, 1000)
        : Number(prior?.adjustmentMcal ?? 0) / 1000;
    const base = tdee(profile);
    guard(base + adjustment > 0);
    const summary = (total: number, p: number, c: number, f: number) =>
      total + ' kcal · Đạm ' + p / 100 + '% · Carb ' + c / 100 + '% · Béo ' + f / 100 + '%';
    return {
      snapshot,
      title: 'Mục tiêu từ ' + snapshot.date,
      before: prior
        ? summary(+prior.targetMcal / 1000, prior.pBp, prior.cBp, prior.fBp)
        : 'Chưa đặt',
      after:
        summary(base + adjustment, pBp, cBp, fBp) +
        ' (TDEE ' +
        base +
        ', điều chỉnh ' +
        adjustment +
        ' kcal)',
      change: {
        kind: 'nutrition',
        value: {
          tdeeMcal: String(base * 1000),
          adjustmentMcal: String(Math.round(adjustment * 1000)),
          pBp,
          cBp,
          fBp,
        },
      },
    };
  }
  const name = text(fields.name);
  const changed = (
    title: string,
    before: string,
    after: string,
    value: ScheduleState,
  ): CoachEdit => ({ snapshot, title, before, after, change: { kind: 'schedule', value } });
  if (op === 'create') {
    check('library', ['name', 'muscleGroup', 'equipment', 'measureType']);
    const item = {
      name,
      muscleGroup: text(fields.muscleGroup, 80),
      equipment: text(fields.equipment, 80),
      measureType: choice(fields.measureType, ['reps', 'duration']),
    };
    return changed(
      'Thêm vào kho',
      'Chưa có bài này',
      [
        name,
        item.muscleGroup,
        item.equipment,
        item.measureType === 'reps' ? 'Số lần' : 'Thời lượng',
      ].join(' · '),
      createCustomExercise(schedule, item),
    );
  }
  const same = (v: string) => v.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi');
  const active = schedule.library.find((e) => !e.archivedAt && same(e.name));
  if (op === 'archive' || op === 'edit') {
    check('library', op === 'archive' ? ['name'] : ['name', 'newName', 'equipment', 'muscleGroup']);
    guard(active?.source === 'custom', 'Chỉ có thể sửa hoặc xóa bài tự tạo trong kho.');
    if (op === 'archive')
      return changed(
        'Xóa khỏi kho',
        active.name,
        'Đưa vào Đã xóa, giữ lịch và lịch sử',
        archiveCustomExercise(schedule, active.id),
      );
    const item = {
      name: 'newName' in fields ? text(fields.newName) : active.name,
      equipment: 'equipment' in fields ? text(fields.equipment, 80) : active.equipment,
      muscleGroup: 'muscleGroup' in fields ? text(fields.muscleGroup, 80) : active.muscleGroup,
      measureType: active.measureType,
    };
    return changed(
      'Sửa bài trong kho',
      [active.name, active.muscleGroup, active.equipment].join(' · '),
      [item.name, item.muscleGroup, item.equipment].join(' · '),
      updateCustomExercise(schedule, active.id, item),
    );
  }
  guard(['set', 'add', 'remove'].includes(op));
  check(
    'schedule',
    op === 'remove'
      ? ['weekday', 'name']
      : ['weekday', 'name', 'sets', 'reps', 'durationSeconds', 'restSeconds'],
  );
  const weekday = number(fields.weekday, 0, 6);
  const day = schedule.defaultWeek.days.find((d) => d.weekday === weekday);
  guard(day);
  const matches = day.exercises.filter((item) =>
    schedule.library.some((e) => e.id === item.exerciseId && same(e.name)),
  );
  const title = VIETNAMESE_WEEKDAYS[weekday] + ' hằng tuần · ' + name;
  let next = schedule,
    index = day.exercises.indexOf(matches[0]);
  if (op === 'add') {
    requireScope('library');
    guard(active && !matches.length, 'Bài phải có trong kho và chưa có trong ngày này.');
    next = addExerciseToDay(schedule, weekday, active.id);
    index = day.exercises.length;
  } else {
    guard(
      matches.length === 1,
      'Không xác định được một bài duy nhất trong lịch tuần. Hãy kiểm tra tên và ngày.',
    );
    if (op === 'remove')
      return changed(
        title,
        describe(matches[0]),
        'Gỡ khỏi ngày này',
        removePlannedExercise(schedule, weekday, index),
      );
  }
  const current = next.defaultWeek.days.find((d) => d.weekday === weekday)?.exercises[index];
  guard(
    current && !current.setTargets?.length,
    'Bài có mục tiêu riêng theo hiệp. Hãy chỉnh thủ công để giữ các mục tiêu này.',
  );
  const amount = (k: string, fallback: number, min: number, max: number) =>
    k in fields ? number(fields[k], min, max) : fallback;
  guard(current.reps !== undefined ? !('durationSeconds' in fields) : !('reps' in fields));
  const patch = {
    sets: amount('sets', current.sets, 1, 100),
    restSeconds: amount('restSeconds', current.restSeconds, 0, 3600),
    ...(current.reps !== undefined
      ? { reps: amount('reps', current.reps, 1, 10000) }
      : { durationSeconds: amount('durationSeconds', current.durationSeconds!, 1, 86400) }),
  };
  return changed(
    title,
    op === 'add' ? 'Chưa lên lịch' : describe(current),
    describe({ ...current, ...patch }),
    updatePlannedExercise(next, weekday, index, patch),
  );
}

function weekProposal(snapshot: Snapshot, days: unknown): CoachEdit {
  guard(
    Array.isArray(days) && days.length === 7,
    'Lịch phải có đủ 7 ngày từ thứ hai đến chủ nhật, gồm cả ngày nghỉ. Chưa lưu.',
  );
  const { schedule } = snapshot;
  const active = schedule.library.filter((e) => !e.archivedAt);
  const rows: ReviewRow[] = [];
  let sessions = 0,
    total = 0;
  const nextDays = days.map((day: unknown, index) => {
    const weekday = (index + 1) % 7;
    const title = VIETNAMESE_WEEKDAYS[weekday];
    const old = schedule.defaultWeek.days.find((d) => d.weekday === weekday);
    guard(
      old && Array.isArray(day) && day.length <= 16,
      title + ': cần danh sách tối đa 16 bài hoặc ngày nghỉ.',
    );
    const ids = new Set<string>();
    const exercises = day.map((row: unknown): PlannedExercise => {
      guard(Array.isArray(row) && row.length === 4, title + ': thiếu thông số bài tập.');
      const name = text(row[0]);
      const matches = active.filter(
        (e) => e.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi'),
      );
      guard(
        matches.length === 1,
        title + ': không xác định được bài “' + name + '” trong kho. Chưa lưu lịch.',
      );
      const [exercise] = matches;
      guard(!ids.has(exercise.id), title + ': lặp bài ' + name + '. Chưa lưu lịch.');
      ids.add(exercise.id);
      return {
        exerciseId: exercise.id,
        sets: number(row[1], 1, 100),
        restSeconds: number(row[3], 0, 3600),
        ...(exercise.measureType === 'reps'
          ? { reps: number(row[2], 1, 10000) }
          : { durationSeconds: number(row[2], 1, 86400) }),
      };
    });
    const names = exercises.map(
      (e) => schedule.library.find((v) => v.id === e.exerciseId)!.name + ' · ' + describe(e),
    );
    const before = old.exercises
      .map(
        (e) =>
          (schedule.library.find((v) => v.id === e.exerciseId)?.name ?? 'Bài cũ') +
          ' · ' +
          describe(e) +
          (e.setTargets?.length ? ' (có mục tiêu từng hiệp)' : ''),
      )
      .join('\n');
    rows.push({
      weekday,
      title,
      before: before || 'Nghỉ',
      after: names.join('\n') || 'Nghỉ',
      exercises: names,
    });
    if (exercises.length) sessions++;
    total += exercises.length;
    return { ...old, exercises };
  });
  guard(sessions > 0, 'Không thể thay cả tuần bằng lịch trống.');
  const value = {
    ...schedule,
    defaultWeek: {
      ...schedule.defaultWeek,
      days: schedule.defaultWeek.days.map((d) => nextDays.find((v) => v.weekday === d.weekday)!),
    },
  };
  const count = schedule.defaultWeek.days.filter((d) => d.exercises.length).length;
  return {
    snapshot,
    title: 'Lịch tập cả tuần',
    before: count + ' buổi hiện tại',
    after: sessions + ' buổi · ' + (7 - sessions) + ' ngày nghỉ · ' + total + ' lượt bài',
    rows,
    change: { kind: 'schedule', value },
  };
}

function batchProposal(snapshot: Snapshot, raw: unknown): CoachEdit {
  guard(
    Array.isArray(raw) && raw.length > 0 && raw.length <= 40,
    'Mỗi đề xuất cần từ 1 đến 40 thao tác.',
  );
  const items: Fields[] = raw.map((value) => {
    guard(value && typeof value === 'object' && !Array.isArray(value) && value.op !== 'batch');
    return value;
  });
  for (const op of ['week', 'target', 'profile'])
    guard(
      items.filter((i) => i.op === op).length <= 1,
      'Hãy gộp các thay đổi cùng loại vào một đề xuất.',
    );
  if (items.some((i) => i.op === 'week'))
    guard(
      !items.some((i) => ['add', 'set', 'remove', 'edit', 'archive'].includes(String(i.op))),
      'Không thể vừa thay lịch cả tuần vừa sửa riêng bài trong lịch hoặc đổi bài cũ trong kho.',
    );
  // Resolve new library entries first and derive nutrition from the final profile.
  const priority = (item: Fields) =>
    item.op === 'target' ? 3 : item.op === 'week' ? 2 : item.op === 'create' ? 0 : 1;
  const ordered = items.slice().sort((a, b) => priority(a) - priority(b));
  let working = snapshot;
  const rows: ReviewRow[] = [];
  const changes = new Map<string, Change>();
  for (const item of ordered) {
    const edit = proposal(working, item);
    const change = edit.change;
    guard(change.kind !== 'batch');
    if (edit.before === edit.after && !edit.rows) continue;
    if (change.kind === 'schedule') working = { ...working, schedule: change.value };
    if (change.kind === 'profile') working = { ...working, profile: change.value };
    changes.set(change.kind, change);
    rows.push(...(edit.rows ?? [{ title: edit.title, before: edit.before, after: edit.after }]));
  }
  guard(changes.size, 'Các giá trị đã có sẵn. Chưa thay đổi dữ liệu.');
  const group = Array.from(changes.values());
  return {
    snapshot,
    title: rows.some((r) => r.weekday !== undefined)
      ? 'Lịch tuần và thay đổi'
      : 'Thay đổi cùng lúc',
    before: 'Chờ duyệt',
    after: rows.length + ' mục',
    rows,
    change: group.length === 1 ? group[0] : { kind: 'batch', changes: group },
  };
}

export function readReply(
  content: string,
  snapshot: Snapshot,
): { text: string; edit?: CoachEdit; invalid?: boolean } {
  const marker = content.search(/(?:^|\n)[ \t]*(?:`{1,3}(?:json)?\s*)?WS_EDIT\b/i);
  if (marker < 0) return { text: content };
  const line = content.slice(marker);
  const payload = line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1);
  try {
    guard(
      !line
        .slice(line.lastIndexOf('}') + 1)
        .replace(/`/g, '')
        .trim(),
    );
    const edit = proposal(snapshot, JSON.parse(payload));
    if (edit.before === edit.after) return { text: 'Giá trị này đã có sẵn. Không có thay đổi.' };
    return { text: content.slice(0, marker).trim() || 'Hãy kiểm tra thay đổi bên dưới.', edit };
  } catch (error) {
    return {
      invalid: true,
      text:
        error instanceof SyntaxError
          ? 'Đề xuất thiếu thông tin. Chưa lưu thay đổi, hãy thử lại.'
          : (error as Error).message,
    };
  }
}

export async function commitEdit(
  edit: CoachEdit,
  current: CoachState,
  actions: {
    saveSchedule: (value: ScheduleState) => Promise<void>;
    profileSaved: (value: ProfileInput) => void;
    nutritionSaved: () => void;
    scheduleSaved?: (value: ScheduleState) => void;
  },
) {
  const { snapshot, change } = edit;
  const stale = 'Dữ liệu đã thay đổi. Hãy yêu cầu AI lập lại đề xuất.';
  guard(
    snapshot.date === localDate() &&
      current.profile === snapshot.profile &&
      current.schedule === snapshot.schedule,
    stale,
  );
  if (change.kind === 'batch') {
    const profile = change.changes.find((c) => c.kind === 'profile')?.value;
    const schedule = change.changes.find((c) => c.kind === 'schedule')?.value;
    const target = change.changes.find((c) => c.kind === 'nutrition')?.value;
    if (target)
      guard((await getDaily025(snapshot.date)).target?.id === snapshot.daily?.target?.id, stale);
    guard(!schedule || actions.scheduleSaved, 'Không thể cập nhật lịch trong phiên này.');
    const documents: Record<string, string> = {};
    if (profile) Object.assign(documents, profileDocuments(profile));
    if (schedule) Object.assign(documents, scheduleDocuments(schedule));
    if (target) {
      const operationId = crypto.randomUUID();
      Object.assign(
        documents,
        targetDocuments({
          ...target,
          effectiveLocalDate: snapshot.date,
          timezone: current.profile.timezone,
          feature024Ref: 'profile:' + current.profile.displayName,
          confirmedAt: new Date().toISOString(),
          operationId,
          idempotencyKey: 'target:' + operationId,
          payloadVersion: 1,
        }).documents,
      );
    }
    await writeItems(documents);
    if (profile) actions.profileSaved(profile);
    if (schedule) actions.scheduleSaved?.(schedule);
    if (target) actions.nutritionSaved();
    return;
  }
  if (change.kind === 'schedule') await actions.saveSchedule(change.value);
  else if (change.kind === 'profile') actions.profileSaved(await saveProfile(change.value));
  else {
    const daily = await getDaily025(snapshot.date);
    guard(daily.target?.id === snapshot.daily?.target?.id, stale);
    const operationId = crypto.randomUUID();
    await setTarget025({
      ...change.value,
      effectiveLocalDate: snapshot.date,
      timezone: current.profile.timezone,
      feature024Ref: 'profile:' + current.profile.displayName,
      confirmedAt: new Date().toISOString(),
      operationId,
      idempotencyKey: 'target:' + operationId,
      payloadVersion: 1,
    });
    actions.nutritionSaved();
  }
}
