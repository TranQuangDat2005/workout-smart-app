import { reconcile, synchronize, type Replica } from './replica';
const email = 'test@example.com';
const local: Replica = {
  origin: 'https://example.com',
  account: { email, version: 3, documents: { profile: '2', plan: '1' } },
  base: { profile: '1', plan: '1' },
};
const remote = { email, version: 4, documents: { profile: '1', plan: '2' } };
test('offline edits and unrelated web edits converge', async () => {
  const put = jest.fn().mockResolvedValue(5);
  const result = await synchronize(local, { get: async () => remote, put });
  expect(put).toHaveBeenCalledWith(email, 4, { profile: '2' });
  expect(result).toMatchObject({
    kind: 'ok',
    refresh: true,
    value: { base: { profile: '2', plan: '2' }, account: { version: 5 } },
  });
});
test('a lost acknowledgement is idempotent', async () => {
  const put = jest.fn();
  await synchronize(local, {
    get: async () => ({ ...remote, documents: local.account.documents }),
    put,
  });
  expect(put).not.toHaveBeenCalled();
});
test('conflict resolution must apply to exactly the reviewed version', async () => {
  const get = async () => ({ ...remote, documents: { profile: '3', plan: '2' } });
  const put = jest.fn().mockResolvedValue(5);
  expect(await synchronize(local, { get, put }, { version: 3, choice: 'device' })).toMatchObject({
    kind: 'conflict',
    conflicts: ['profile'],
  });
  expect(await synchronize(local, { get, put }, { version: 4, choice: 'server' })).toMatchObject({
    value: { base: { profile: '3', plan: '2' } },
  });
  expect(put).not.toHaveBeenCalled();
  await synchronize(local, { get, put }, { version: 4, choice: 'device' });
  expect(put).toHaveBeenCalledWith(email, 4, { profile: '2' });
});
test('account mismatch, restored servers and concurrent writes preserve pending edits', async () => {
  expect(() => reconcile(local, { ...remote, email: 'other' })).toThrow();
  expect(() => reconcile(local, { ...remote, version: 1 })).toThrow();
  await expect(
    synchronize(local, {
      get: async () => remote,
      put: async () => {
        throw Error('409');
      },
    }),
  ).rejects.toThrow('409');
  expect(local.base.profile).toBe('1');
});
