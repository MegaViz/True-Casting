import { shouldPersistQuery, trimInfinitePages } from '@/api/queryClient';

describe('persisted query cache', () => {
  it('keeps only the first page of infinite queries', () => {
    const client = {
      clientState: {
        queries: [
          { state: { data: { pages: [[1], [2], [3]], pageParams: [null, 'a', 'b'] } } },
          { state: { data: { id: 'x' } } },
        ],
      },
    };
    const trimmed = trimInfinitePages(client);
    expect(trimmed.clientState.queries[0]?.state.data).toEqual({
      pages: [[1]],
      pageParams: [null],
    });
    expect(trimmed.clientState.queries[1]).toBe(client.clientState.queries[1]);
  });

  it('does not persist chat messages, errors or unknown roots', () => {
    expect(shouldPersistQuery(['chat', 'messages', 't1'], false)).toBe(false);
    expect(shouldPersistQuery(['chat', 'threads'], false)).toBe(true);
    expect(shouldPersistQuery(['feed'], true)).toBe(false);
    expect(shouldPersistQuery(['kyc'], false)).toBe(false);
  });
});
