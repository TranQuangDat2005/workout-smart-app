import { getDaily025, type Daily025 } from '../../desktop/meal025';
import type { ProfileInput } from '../../desktop/profile';
import { missingTdeeFields, tdee } from '../../domain/nutrition';
import {
  localDate,
  resolveDay,
  type ScheduleState,
  type PlannedExercise,
} from '../../domain/schedule';

export const sections = {
  profile: ['Hồ sơ', 'Tuổi, giới tính, chiều cao, cân nặng, vận động, mục tiêu và TDEE'],
  schedule: [
    'Lịch tập',
    'Lịch tuần mặc định và buổi hôm nay, gồm tên bài, số hiệp, số lần và thời gian nghỉ',
  ],
  library: ['Kho bài tập', 'Tên, nhóm cơ, dụng cụ và kiểu đo của các bài đang dùng'],
  nutrition: [
    'Dinh dưỡng',
    'Tổng đã ăn, dự kiến, mục tiêu năng lượng và tỷ lệ đạm, carb, béo hôm nay',
  ],
} as const;
export type Scope = keyof typeof sections;
export const scopeNames = Object.keys(sections) as Scope[];
export interface CoachState {
  profile: ProfileInput;
  schedule: ScheduleState;
}
export interface Snapshot extends CoachState {
  scopes: Scope[];
  date: string;
  daily?: Daily025;
}

const commands: Record<Scope, string> = {
  profile:
    'profile: age, weightKg, heightCm, sex(male/female), goalType(maintain/weight_loss/muscle_gain/endurance), activityLevel(sedentary/light/moderate/active/very_active).',
  schedule:
    'set: weekday, name, sets?, reps? hoặc durationSeconds?, restSeconds?. remove: weekday, name. Chỉ sửa lịch tuần lặp lại, không sửa buổi đang tập, ngoại lệ hay chiến dịch.',
  library:
    'create: name,muscleGroup,equipment,measureType(reps/duration). edit: name,newName?,muscleGroup?,equipment?. archive: name (xóa khỏi kho).',
  nutrition:
    'target: adjustmentKcal? (chênh lệch so với TDEE), proteinPct?, carbPct?, fatPct? (đủ 3, tổng 100%). Chỉ dùng các số người dùng yêu cầu, không tự đặt mục tiêu.',
};
const protocol =
  'Dùng dữ liệu để trả lời. Khi được yêu cầu thay đổi, hãy đề xuất trực tiếp: một câu ngắn rồi một dòng cuối bắt đầu WS_EDIT và một đối tượng JSON có khóa "op" là tên thao tác trước dấu hai chấm, các trường khác cùng cấp. Ví dụ định dạng: WS_EDIT {"op":"set","weekday":1,"name":"Squat","sets":4}. Không chép dữ liệu ví dụ. Không bọc trong Markdown. Để sửa nhiều thứ cùng lúc, dùng một WS_EDIT {"op":"batch","changes":[...]} chứa các đối tượng thao tác. Không lồng batch. Tối đa 40 thao tác. Gộp các thay đổi hồ sơ trong một profile, chỉ ghi các trường thay đổi; chỉ một target. Chỉ dùng thao tác được phép, không thêm trường dư. Nếu thiếu thông tin hãy hỏi lại. Không xuất WS_EDIT nếu chỉ tư vấn. Luôn cung cấp trường định danh. Dấu ? chỉ trường tùy chọn và không thuộc tên trường. Nếu chưa được bật nhóm cần thiết, chỉ rõ nhóm cần bật trong Dữ liệu. Dùng tên chính xác, weekday là số từ 0 (Chủ nhật) tới 6 (Thứ bảy).';

export async function buildRequest(question: string, state: CoachState, scopes: Scope[]) {
  const date = localDate();
  const { profile, schedule } = state;
  const snapshot: Snapshot = { ...state, date, scopes: [...scopes] };
  if (!scopes.length) return { prompt: question, snapshot };
  const data: Record<string, unknown> = { date, weekday: new Date(date + 'T12:00:00').getDay() };
  const rules = scopes.map((s) => commands[s]);
  if (scopes.includes('profile')) {
    const { age, weightKg, heightCm, sex, activityLevel, goalType } = profile;
    data.profile = {
      age,
      weightKg,
      heightCm,
      sex,
      activityLevel,
      goalType,
      tdeeKcal: missingTdeeFields(profile).length ? undefined : tdee(profile),
    };
  }
  if (scopes.includes('nutrition')) {
    const daily = await getDaily025(date);
    snapshot.daily = daily;
    const { target, summary } = daily;
    data.nutrition = {
      eatenKcal: +summary.eatenEnergyMcal / 1000,
      plannedKcal: +summary.plannedEnergyMcal / 1000,
      eatenGrams: {
        protein: +summary.proteinMg / 1000,
        carb: +summary.carbMg / 1000,
        fat: +summary.fatMg / 1000,
      },
      target: target
        ? {
            kcal: +target.targetMcal / 1000,
            adjustmentKcal: +target.adjustmentMcal / 1000,
            proteinPct: target.pBp / 100,
            carbPct: target.cBp / 100,
            fatPct: target.fBp / 100,
          }
        : null,
    };
  }
  const candidates = schedule.library.filter((e) => !e.archivedAt);
  const names = new Map(schedule.library.map((e) => [e.id, e.name]));
  const pack = (item: PlannedExercise) => [
    names.get(item.exerciseId),
    item.sets,
    item.reps ?? null,
    item.durationSeconds ?? null,
    item.restSeconds,
  ];
  if (scopes.includes('schedule')) {
    const today = resolveDay(schedule, date);
    data.exerciseColumns = ['name', 'sets', 'reps', 'durationSeconds', 'restSeconds'];
    data.defaultWeek = schedule.defaultWeek.days.map((d) => ({
      weekday: d.weekday,
      exercises: d.exercises.map(pack),
    }));
    data.today = { source: today.source, exercises: today.exercises.map(pack) };
    if (scopes.includes('library')) {
      rules.push(
        'add: weekday,name (phải có trong kho), sets?, reps? hoặc durationSeconds?, restSeconds?.',
      );
      rules.push(
        'Khi lập cả tuần, BẮT BUỘC trả op week, không chỉ mô tả. WS_EDIT {"op":"week","days":[[],[],[],[],[],[],[]]}. days có đúng 7 mảng từ Thứ hai tới Chủ nhật. Mỗi ngày tối đa 16 bài, theo thứ tự tập, ngày nghỉ là []. Mỗi bài là mảng [tên chính xác trong library, số hiệp, số lần nếu reps hoặc số giây nếu duration, giây nghỉ]. Ví dụ một ngày: [["Squat",3,10,60],["Plank",2,30,45]]. Chỉ dùng bài có sẵn, không lặp bài trong ngày. Dựa trên hồ sơ và yêu cầu người dùng, bố trí ngày nghỉ hợp lý. Khi lập tuần cùng các thay đổi khác, đặt week bên trong batch. Không kèm add/set/remove/edit/archive khi dùng week, không lặp lại lịch bằng văn bản. Nếu kho trống hãy yêu cầu bổ sung bài.',
      );
    }
  }
  const serialize = () =>
    'WS1\n' + JSON.stringify({ protocol: protocol + ' ' + rules.join(' '), data, question });
  if (scopes.includes('library')) {
    const entries: string[][] = [];
    data.libraryColumns = ['name', 'muscleGroup', 'equipment', 'measureType'];
    data.library = entries;
    data.libraryTotal = candidates.length;
    const query = question.toLocaleLowerCase('vi');
    const score = (name: string) => Number(query.includes(name.toLocaleLowerCase('vi')));
    for (const e of candidates.sort((a, b) => score(b.name) - score(a.name))) {
      entries.push([e.name, e.muscleGroup, e.equipment, e.measureType]);
      if (serialize().length > 10000) {
        entries.pop();
        break;
      }
    }
  }
  if (scopes.includes('library') && candidates.length && !(data.library as string[][]).length)
    throw Error('Không đủ chỗ gửi kho bài. Hãy rút ngắn câu hỏi hoặc chọn ít nhóm hơn.');
  const prompt = serialize();
  if (prompt.length > 10000)
    throw Error('Dữ liệu quá dài. Hãy chọn ít nhóm hơn hoặc rút ngắn câu hỏi.');
  return { prompt, snapshot };
}
