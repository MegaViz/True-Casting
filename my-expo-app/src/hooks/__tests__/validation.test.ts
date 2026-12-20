import { email, validateForm } from '@truecasting/validation';

import { useFieldErrors } from '@/hooks/useFieldErrors';

// Proves the shared package resolves from the app (jest alias + tsconfig path).
describe('shared validation in the app', () => {
  it('validates with the same rules as the web', () => {
    expect(
      validateForm({ email: { label: 'Email', required: true, rules: [email()] } }, { email: 'x' })
    ).toEqual({ email: 'Please enter a valid email address.' });
    expect(typeof useFieldErrors).toBe('function');
  });
});
