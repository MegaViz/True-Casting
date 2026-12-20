import { fireEvent, render, screen } from '@testing-library/react-native';
import { Try } from 'expo-router/build/views/Try';
import * as SplashScreen from 'expo-splash-screen';
import { Text } from 'react-native';

import { ErrorBoundary } from '@/components/layout/RouteErrorBoundary';

jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn(async () => undefined) }));
jest.mock('expo-router/build/views/Splash', () => ({ hideAsync: jest.fn() }));

it('recovers a crashing route and does not show raw exception data', async () => {
  let crash = true;
  function Screen() {
    if (crash) throw new Error('private runtime detail');
    return <Text>Recovered screen</Text>;
  }
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    await render(
      <Try catch={ErrorBoundary}>
        <Screen />
      </Try>
    );
    expect(screen.getByText('Could not load this')).toBeVisible();
    expect(screen.queryByText('private runtime detail')).toBeNull();
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
    crash = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Recovered screen')).toBeVisible();
  } finally {
    consoleError.mockRestore();
  }
});
