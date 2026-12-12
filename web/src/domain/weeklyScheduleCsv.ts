import { normalizeCsvLabel, readCsvRecords } from './delimitedText';
import { addExerciseToDay, updatePlannedExercise, VIETNAMESE_WEEKDAYS, type ScheduleState } from './schedule';

const columns = [
  ['ngay tap','weekday'],
  ['ten bai tap','name','exercise'],
  ['so hiep','sets'],
  ['so lan','reps'],
  ['thoi luong (giay)','thoi luong giay','duration seconds','durationseconds'],
  ['nghi (giay)','nghi giay','thoi gian nghi (giay)','rest seconds','restseconds'],
] as const;

const dayAliases = VIETNAMESE_WEEKDAYS.map((day,index)=>[
  normalizeCsvLabel(day),
  index === 0 ? 'cn' : 'thu '+(index+1),
  index === 0 ? 'chu nhat' : 't'+(index+1),
]);
const exerciseNameKey = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase('vi');
const wholeNumber = (text: string) => /^\d+$/u.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : NaN;

export function previewWeeklyScheduleCsv(text: string, state: ScheduleState) {
  const {records,values} = readCsvRecords(text,columns,
    'Cần đủ sáu cột: Ngày tập, Tên bài tập, Số hiệp, Số lần, Thời lượng (giây), Nghỉ (giây).');
  let next = state;
  const rows: Array<{line:number;day:string;name:string;sets:number;target:string;restSeconds:number}> = [];
  const issues: Array<{line:number;message:string}> = [];
  for (const entry of records) {
    try {
      const [dayText,name,setsText,repsText,durationText,restText] = values(entry.line);
      const weekday = dayAliases.findIndex(aliases=>aliases.includes(normalizeCsvLabel(dayText)));
      const day = next.defaultWeek.days.find(item=>item.weekday===weekday);
      if (!day) throw new Error('Ngày tập phải là Thứ hai đến Chủ nhật.');
      const matches = state.library.filter(item=>!item.archivedAt && exerciseNameKey(item.name)===exerciseNameKey(name));
      if (matches.length !== 1) throw new Error(matches.length
        ? 'Tên bài tập khớp nhiều bài trong Kho.'
        : `Chưa có bài “${name}” đang hoạt động trong Kho bài tập.`);
      const [exercise] = matches;
      if (day.exercises.some(item=>item.exerciseId===exercise.id)) throw new Error(`Bài “${exercise.name}” đã có trong lịch ${day.title}.`);
      const sets = wholeNumber(setsText);
      const restSeconds = wholeNumber(restText);
      if (!Number.isInteger(sets) || sets < 1 || sets > 100) throw new Error('Số hiệp phải là số nguyên từ 1 đến 100.');
      if (!Number.isInteger(restSeconds) || restSeconds < 0 || restSeconds > 3600) throw new Error('Nghỉ phải là số nguyên từ 0 đến 3600 giây.');
      const usesReps = exercise.measureType === 'reps';
      const value = wholeNumber(usesReps ? repsText : durationText);
      if (!Number.isInteger(value) || value < 1 || (usesReps ? durationText : repsText)) throw new Error(usesReps
        ? 'Bài này cần Số lần là số nguyên dương. Để trống Thời lượng.'
        : 'Bài này cần Thời lượng (giây) là số nguyên dương. Để trống Số lần.');
      const patch = usesReps ? {sets,reps:value,restSeconds} : {sets,durationSeconds:value,restSeconds};
      const appended = addExerciseToDay(next,weekday,exercise.id);
      next = updatePlannedExercise(appended,weekday,day.exercises.length,patch);
      rows.push({line:entry.number,day:day.title,name:exercise.name,sets,target:`${value} ${usesReps ? 'lần' : 'giây'}`,restSeconds});
    } catch (cause) {
      issues.push({line:entry.number,message:(cause as Error).message});
    }
  }
  return {next,rows,issues};
}
