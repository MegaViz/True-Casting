import { fireEvent, render, screen } from '@testing-library/react-native';

import { stepsFor, tracksFor } from '@/features/onboarding/talentSteps';
import type { Catalog } from '@/api/types';
import { Button, Segmented, TextField, Toggle } from '@/components/ui';
import { OtpBoxes } from '@/features/auth/OtpBoxes';
import { MaskedText } from '@/features/chat/MessageBubble';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

describe('OTP input', () => {
  it('keeps digits only and caps at six (paste and autofill)', async () => {
    const onChange = jest.fn();
    await render(<OtpBoxes value="" onChange={onChange} accessibilityLabel="Verification code" />);
    await fireEvent.changeText(screen.getByLabelText('Verification code'), '12 34-5678');
    expect(onChange).toHaveBeenCalledWith('123456');
  });
});

describe('masked chat text', () => {
  it('renders hidden contacts as separate chips', async () => {
    await render(<MaskedText text="Call me on [number hidden] today" mine={false} />);
    expect(screen.getByText(/number hidden/)).toBeTruthy();
    expect(screen.getByText(/Call me on/)).toBeTruthy();
  });
});

describe('Spotlight UI primitives', () => {
  it('renders Segmented tabs and switches selection on press', async () => {
    const onChange = jest.fn();
    await render(
      <Segmented
        value="COLLAB"
        onChange={onChange}
        options={[
          { value: 'COLLAB', label: 'Brand Collabs' },
          { value: 'CASTING', label: 'Casting Calls' },
        ]}
      />
    );
    await fireEvent.press(screen.getByText('Casting Calls'));
    expect(onChange).toHaveBeenCalledWith('CASTING');
  });

  it('toggles switch state via Toggle', async () => {
    const onChange = jest.fn();
    await render(<Toggle value={false} onChange={onChange} label="Alerts" />);
    await fireEvent.press(screen.getByRole('switch', { name: 'Alerts' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('reveals and hides password on TextField secureTextEntry', async () => {
    await render(<TextField label="Password" value="secret123" secureTextEntry />);
    const input = screen.getByLabelText('Password');
    expect(input.props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
  });

  it('fires Button onPress when enabled and suppresses when disabled', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<Button label="Continue" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(<Button label="Continue" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('talent onboarding steps', () => {
  const catalog = {
    categories: [
      { code: 'INFLUENCER', label: 'Influencer', kind: 'TALENT', track: 'CREATOR' },
      { code: 'ACTOR', label: 'Actor', kind: 'TALENT', track: 'CASTING' },
      { code: 'MODEL', label: 'Model', kind: 'TALENT', track: 'BOTH' },
    ],
  } as unknown as Catalog;

  it('follows the API tracks of the chosen categories', () => {
    expect(tracksFor(['ACTOR'], catalog)).toEqual({ creator: false, casting: true });
    expect(tracksFor(['MODEL'], catalog)).toEqual({ creator: true, casting: true });
    expect(stepsFor(tracksFor(['INFLUENCER'], catalog)).map((s) => s.id)).toEqual([
      'basic',
      'roles',
      'open-to',
      'creator',
      'rates',
      'kyc',
    ]);
  });
});
