import { openBrowserAsync } from 'expo-web-browser';

import { openUrl } from '@/lib/links';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('@/api/queryClient', () => ({ queryClient: {} }));

beforeEach(() => jest.clearAllMocks());

it.each(['https://example.com/path', 'http://example.com/path'])('opens %s', (url) => {
  openUrl(url);
  expect(openBrowserAsync).toHaveBeenCalledWith(url);
});

it.each([
  'javascript:alert(1)',
  'intent://host',
  'file:///tmp/a',
  'custom://host',
  '',
  '//host',
  'https://[',
])('ignores %s', (url) => {
  expect(openUrl(url)).toBeUndefined();
  expect(openBrowserAsync).not.toHaveBeenCalled();
});
