import { previewExerciseCsv } from './exerciseCsv';
import { createCustomExercise, initialSchedule } from './schedule';

test('reads BOM, reordered Vietnamese columns, quoted separators and escaped quotes',()=>{
  const state = initialSchedule();
  const result = previewExerciseCsv('\uFEFFKiểu đo;Tên bài tập;Dụng cụ;Nhóm cơ\r\nThời lượng;"Plank; ""nghiêng""";Thảm;Core',state);
  expect(result.rows).toEqual([{name:'Plank; "nghiêng"',equipment:'Thảm',muscleGroup:'Core',measureType:'duration',line:2}]);
  expect(result.next.library[0]).toMatchObject({source:'custom',measureType:'duration'});
  expect(result.next.defaultWeek).toBe(state.defaultWeek);
  expect(state.library).toEqual([]);
});

test('rejects duplicate and malformed rows with original line numbers',()=>{
  const state = createCustomExercise(initialSchedule(),{name:'Chống đẩy',muscleGroup:'Ngực',equipment:'Không',measureType:'reps'});
  const result = previewExerciseCsv([
    'name,muscle_group,equipment,measure_type',
    '',
    'chống đẩy,Ngực,Không,reps',
    'Bài mới,Lưng,Dây,reps',
    'Bài mới,Lưng,Dây,reps',
    'Sai kiểu,Lưng,Dây,kg',
    '"Thiếu ngoặc,Lưng,Dây,reps',
    '"Sai"abc,Lưng,Dây,reps',
    'Không" đúng,Lưng,Dây,reps',
    'Thiếu,Lưng,Dây',
    'Thiếu nhóm,,Dây,reps',
  ].join('\n'),state);
  expect(result.rows.map(row=>row.name)).toEqual(['Bài mới']);
  expect(result.issues.map(issue=>issue.line)).toEqual([3,5,6,7,8,9,10,11]);
  expect(result.next.library).toHaveLength(2);
});

test('requires data and the exact four supported columns, and enforces the row cap',()=>{
  const state = initialSchedule();
  const header = 'Tên bài tập;Nhóm cơ;Dụng cụ;Kiểu đo';
  expect(()=>previewExerciseCsv('',state)).toThrow('đang trống');
  expect(()=>previewExerciseCsv(header,state)).toThrow('chưa có dòng');
  expect(()=>previewExerciseCsv(header+';Số hiệp\nBài A;Lưng;Dây;Số lần;3',state)).toThrow('bốn cột');
  expect(()=>previewExerciseCsv(header+'\n'+'Bài A;Lưng;Dây;Số lần\n'.repeat(501),state)).toThrow('tối đa 500');
});
