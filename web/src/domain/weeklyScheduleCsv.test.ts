import { addExerciseToDay, createCampaign, initialSchedule, type Exercise } from './schedule';
import { previewWeeklyScheduleCsv } from './weeklyScheduleCsv';

const squat: Exercise = {id:'squat',name:'Squat',muscleGroup:'Chân',equipment:'Tạ',measureType:'reps'};
const plank: Exercise = {id:'plank',name:'Plank',muscleGroup:'Core',equipment:'Thảm',measureType:'duration'};
const header = 'Ngày tập;Tên bài tập;Số hiệp;Số lần;Thời lượng (giây);Nghỉ (giây)';

test('appends CSV targets to the correct days without changing campaign snapshots or existing entries',()=>{
  const base = {...initialSchedule(),library:[squat,plank]};
  const state = createCampaign(addExerciseToDay(base,1,plank.id),'Mẫu cũ','2030-01-01',2);
  const result = previewWeeklyScheduleCsv(`${header}\nT2;squat;4;12;;0\nThứ tư;Plank;2;;45;30\nCN;Squat;3;10;;60`,state);
  expect(result.issues).toEqual([]);
  expect(result.rows.map(row=>[row.day,row.target])).toEqual([['Thứ hai','12 lần'],['Thứ tư','45 giây'],['Chủ nhật','10 lần']]);
  expect(result.next.defaultWeek.days[1].exercises).toEqual([
    state.defaultWeek.days[1].exercises[0],{exerciseId:'squat',sets:4,reps:12,restSeconds:0},
  ]);
  expect(result.next.defaultWeek.days[3].exercises).toEqual([{exerciseId:'plank',sets:2,durationSeconds:45,restSeconds:30}]);
  expect(result.next.campaigns).toBe(state.campaigns);
  expect(state.defaultWeek.days[3].exercises).toEqual([]);
});

test('reports invalid numbers, target type, duplicates and missing or ambiguous exercises',()=>{
  const base = {...initialSchedule(),library:[squat,plank,{...squat,id:'archived',name:'Cũ',archivedAt:'2026-01-01'}, {...squat,id:'dup1',name:'Trùng'}, {...squat,id:'dup2',name:'trùng'}]};
  const state = addExerciseToDay(base,1,squat.id);
  const csv = [
    'weekday,name,sets,reps,duration_seconds,rest_seconds',
    'Thứ 2,Squat,3,12,,60',
    'T3,Squat,3,12,,60',
    'T3,Squat,4,10,,55',
    'T4,Plank,3,1,45,0',
    'T4,Plank,0,,45,0',
    'T4,Plank,3,,45,3601',
    'T4,Squat,3,,45,0',
    'T8,Plank,3,,45,0',
    'CN,Cũ,3,12,,60',
    'CN,Trùng,3,12,,60',
    'CN,"Thiếu dấu,3,12,,60',
  ].join('\n');
  const result = previewWeeklyScheduleCsv(csv,state);
  expect(result.rows.map(row=>row.line)).toEqual([3]);
  expect(result.issues.map(row=>row.line)).toEqual([2,4,5,6,7,8,9,10,11,12]);
  expect(result.issues.map(row=>row.message)).toEqual([
    expect.stringMatching(/đã có trong lịch/),expect.stringMatching(/đã có trong lịch/),
    expect.stringMatching(/cần Thời lượng/),expect.stringMatching(/Số hiệp/),expect.stringMatching(/Nghỉ/),
    expect.stringMatching(/cần Số lần/),expect.stringMatching(/Ngày tập/),expect.stringMatching(/Chưa có bài/),
    expect.stringMatching(/khớp nhiều/),expect.stringMatching(/ngoặc kép/),
  ]);
});

test('rejects catalog CSV as a weekly schedule',()=>{
  expect(()=>previewWeeklyScheduleCsv('Tên bài tập;Nhóm cơ;Dụng cụ;Kiểu đo\nA;Chân;Tạ;Số lần',initialSchedule())).toThrow('Cần đủ sáu cột');
});
