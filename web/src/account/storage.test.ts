import { attachAccount, readItem, writeItems } from './storage';

test('keeps personal data in memory and advances the version only after server success',async()=>{
  await writeItems({old:'desktop'});
  expect(readItem('old')).toBe('desktop');
  attachAccount({email:'owner@example.test',version:3,documents:{mine:'before'}});
  expect(readItem('old')).toBeNull();
  const fetcher = jest.fn();
  global.fetch = fetcher;
  fetcher.mockResolvedValueOnce({ok:false,status:409,json:async()=>({error:'Tải lại'})});
  await expect(writeItems({mine:'stale'})).rejects.toThrow('Tải lại');
  expect(readItem('mine')).toBe('before');
  fetcher.mockResolvedValueOnce({ok:true,json:async()=>({version:4})});
  const pending = writeItems({mine:'after'});
  await expect(writeItems({mine:'other'})).rejects.toThrow('Đang lưu');
  await pending;
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({email:'owner@example.test',version:3,changes:{mine:'after'}});
  expect(readItem('mine')).toBe('after');
  expect(localStorage.getItem('mine')).toBeNull();
});
