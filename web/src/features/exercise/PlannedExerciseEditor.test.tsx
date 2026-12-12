import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import PlannedExerciseEditor from './PlannedExerciseEditor';

test('saves reps target and exposes reorder actions',()=>{
  const save=jest.fn();const move=jest.fn();
  render(<PlannedExerciseEditor item={{exerciseId:'push-up',sets:3,reps:10,restSeconds:60}} exercise={{id:'push-up',name:'Chống đẩy',muscleGroup:'Ngực',equipment:'Không',measureType:'reps',source:'seed'}} index={1} onSave={save} onMove={move}/>);
  fireEvent.change(screen.getByLabelText('Hiệp Chống đẩy'),{target:{value:'4'}});
  fireEvent.change(screen.getByLabelText('Target Chống đẩy'),{target:{value:'8'}});
  fireEvent.change(screen.getByLabelText('Nghỉ Chống đẩy'),{target:{value:'90'}});
  fireEvent.click(screen.getByRole('button',{name:'Lưu target Chống đẩy'}));
  expect(save).toHaveBeenCalledWith({sets:4,reps:8,restSeconds:90});
  fireEvent.click(screen.getByRole('button',{name:'Đưa Chống đẩy lên'}));
  expect(move).toHaveBeenCalledWith(-1);
});
