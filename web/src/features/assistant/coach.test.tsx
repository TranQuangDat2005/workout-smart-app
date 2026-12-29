import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { addExerciseToDay,createCustomExercise,initialSchedule } from '../../domain/schedule';
import { getDaily025 } from '../../desktop/meal025';
import { getProfile } from '../../desktop/profile';
import AssistantMarkdown from './AssistantMarkdown';
import { buildRequest,scopeNames } from './coachContext';
import { commitEdit,readReply } from './coachEdit';

const profile={displayName:'Private Name',age:28,sex:'male' as const,activityLevel:'moderate' as const,heightCm:175,weightKg:64,goalType:'maintain' as const,timezone:'Asia/Ho_Chi_Minh'};
const item={name:'Chống đẩy',muscleGroup:'Ngực',equipment:'Thảm',measureType:'reps' as const};
function sample(){
 const state=createCustomExercise(initialSchedule(),item);
 const schedule=addExerciseToDay(state,1,state.library[0].id);
 return {profile,schedule};
}
function actions(){return {saveSchedule:jest.fn(),profileSaved:jest.fn(),nutritionSaved:jest.fn()}}
beforeEach(()=>localStorage.clear());
test('Gemini markdown: normal and escaped emphasis, nested bullets, no executable HTML or remote image',()=>{
 const md='**Google Gemini**\n\n1\\. \\*\\*Tính TDEE & Macro:\\*\\*\n   \\* Vào mục \\*\\*Thực đơn\\*\\*\n\n2\\. \\*\\*Chỉnh sửa lịch tập:\\*\\*\n   \\* Chọn lịch\n\n<img src="https://example.test/tracker"/>\n\n![ảnh](https://example.test/image) [bad](javascript:alert(1))';
 const {container}=render(<AssistantMarkdown text={md}/>);
 expect(screen.getByText('Tính TDEE & Macro:').tagName).toBe('STRONG');
 expect(container.querySelectorAll('ol > li')).toHaveLength(2);
 expect(container.querySelector('ol ul li strong')).toHaveTextContent('Thực đơn');
 expect(container.querySelector('img,a,script')).toBeNull();
});
test('default mode sends only question and shared fields exclude identity and hidden groups',async()=>{
 const state=sample();
 expect((await buildRequest('hello',state,[])).prompt).toBe('hello');
 const {prompt}=await buildRequest('hi',state,['profile']);
 expect(prompt).not.toContain(profile.displayName);
 expect(prompt).not.toContain(item.name);
 const data=JSON.parse(prompt.slice(4)).data;
 expect(data.profile.weightKg).toBe(64);
 expect(data.nutrition).toBeUndefined();
 const full=(await buildRequest('hi',state,scopeNames)).prompt;
 expect(full).toContain(item.name);
 expect(full).not.toContain(state.schedule.library[0].id);
 expect(full).not.toContain(profile.displayName);
});
test('only confirmed profile changes persist, stale data and unauthorized keys are rejected',async()=>{
 const state=sample(),save=actions();
 const {snapshot}=await buildRequest('cân nặng 65',state,['profile']);
 for(const raw of ['{"op":"archive","name":"Chống đẩy"}','{"op":"profile","weightKg":-1}','{"op":"profile","weightKg":69,"role":"admin"}','bad json','{}','{"op":"profile","weightKg":67} trailing']){
  expect(readReply('WS_EDIT '+raw,snapshot).edit).toBeUndefined();
 }
 const result=readReply('Đề xuất\nWS_EDIT {"op":"profile","weightKg":65}',snapshot);
 expect(result.text).toBe('Đề xuất');
 expect(await getProfile()).toBeNull();
 await expect(commitEdit(result.edit!,{...state,profile:{...profile,age:27}},save)).rejects.toThrow('đã thay đổi');
 await commitEdit(result.edit!,state,save);
 expect((await getProfile())?.weightKg).toBe(65);
 expect(save.profileSaved).toHaveBeenCalledTimes(1);
});
test('weekly edits and library actions use domain validation, no existing session mutations',async()=>{
 const state=sample(),save=actions();
 const {snapshot}=await buildRequest('lịch',state,['schedule','library']);
 const parse=(op:string,extra={})=>readReply('WS_EDIT '+JSON.stringify({op,name:item.name,...extra}),snapshot).edit;
 const edit=parse('set',{weekday:1,sets:4});
 expect(save.saveSchedule).not.toHaveBeenCalled();
 expect(edit?.after).toContain('4 hiệp');
 expect(parse('set',{weekday:1,durationSeconds:44})).toBeUndefined();
 expect(parse('add',{weekday:2})?.before).toBe('Chưa lên lịch');
 expect(parse('remove',{weekday:1})?.after).toContain('Gỡ');
 expect(parse('edit',{newName:'Push-up'})?.after).toContain('Push-up');
 expect(parse('archive')?.after).toContain('Đã xóa');
 expect(parse('create',{...item,name:'Plank',measureType:'duration'})?.after).toContain('Plank');
 await commitEdit(edit!,state,save);
 expect(save.saveSchedule.mock.calls[0][0].defaultWeek.days[1].exercises[0].sets).toBe(4);
 expect(state.schedule.defaultWeek.days[1].exercises[0].sets).toBe(3);
});
test('nutrition targets use deterministic TDEE, reject invalid ratios and stale revisions',async()=>{
 const state=sample(),save=actions();
 const {snapshot}=await buildRequest('đạm 30 carb 40 béo 30',state,['nutrition']);
 expect(readReply('WS_EDIT {"op":"target","proteinPct":120}',snapshot).edit).toBeUndefined();
 const {edit}=readReply('WS_EDIT {"op":"target","proteinPct":30,"carbPct":40,"fatPct":30}',snapshot);
 expect((await getDaily025(snapshot.date)).target).toBeNull();
 await commitEdit(edit!,state,save);
 expect((await getDaily025(snapshot.date)).target?.pBp).toBe(3000);
 expect(save.nutritionSaved).toHaveBeenCalled();
 await expect(commitEdit(edit!,state,save)).rejects.toThrow('đã thay đổi');
});
