import { normalizeCsvLabel, readCsvRecords } from './delimitedText';
import { createCustomExercise, type ExerciseInput, type ScheduleState } from './schedule';

const columns = [
  ['ten bai tap', 'name'],
  ['nhom co', 'muscle group', 'musclegroup'],
  ['dung cu', 'equipment'],
  ['kieu do', 'measure type', 'measuretype'],
] as const;

export function previewExerciseCsv(text: string, state: ScheduleState) {
  const {records,values} = readCsvRecords(text,columns,'Cần đúng bốn cột: Tên bài tập, Nhóm cơ, Dụng cụ, Kiểu đo.');

  let next = state;
  const rows: Array<ExerciseInput & {line: number}> = [];
  const issues: Array<{line:number; message:string}> = [];
  for (const entry of records) {
    try {
      const [name,muscleGroup,equipment,type] = values(entry.line);
      const kind = normalizeCsvLabel(type);
      const measureType = kind === 'reps' || kind === 'so lan' ? 'reps'
        : kind === 'duration' || kind === 'thoi luong' ? 'duration' : undefined;
      if (!measureType) throw new Error('Kiểu đo phải là Số lần hoặc Thời lượng.');
      const input = {name,muscleGroup,equipment,measureType} satisfies ExerciseInput;
      next = createCustomExercise(next,input);
      rows.push({...input,line:entry.number});
    } catch (cause) {
      issues.push({line:entry.number,message:(cause as Error).message});
    }
  }
  return {next,rows,issues};
}
