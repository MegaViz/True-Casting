jest.mock('expo-device', () => ({ isDevice: true }));

describe('push notifications', () => {
  it('does not load expo-notifications when push is disabled or in Expo Go', async () => {
    const mockNotifications = jest.fn(() => {
      throw new Error('expo-notifications should not be loaded');
    });
    jest.doMock('expo-notifications', mockNotifications);

    let push!: typeof import('@/lib/push');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      push = require('@/lib/push');
    });

    expect(push.pushEnabled()).toBe(false);
    await expect(push.enablePush()).resolves.toBe(false);
    const unsubscribe = push.listenForNotificationTaps(jest.fn());
    expect(typeof unsubscribe).toBe('function');
    unsubscribe();
    expect(mockNotifications).not.toHaveBeenCalled();
  });
});
