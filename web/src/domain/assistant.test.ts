import { answerLocally } from './assistant';
import { ProfileInput } from '../desktop/profile';
const profile:ProfileInput={displayName:'Đạt',age:30,heightCm:170,weightKg:70,sex:'male',activityLevel:'moderate',goalType:'weight_loss',calorieStrategy:'suggested',timezone:'Asia/Ho_Chi_Minh'};
test('creates a preview proposal without mutating profile',()=>{const reply=answerLocally('Tôi nên giảm bao nhiêu calo?',profile);expect(reply.proposal?.adjustment).toBeLessThan(0);expect(profile.customCalorieAdjustment).toBeUndefined()});
test('requests missing profile data instead of inventing values',()=>expect(answerLocally('TDEE?',{...profile,age:undefined}).proposal).toBeUndefined());
