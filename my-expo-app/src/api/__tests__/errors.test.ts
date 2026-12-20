import { ApiError, errorMessage, isRetryable } from '@/api/errors';

describe('error mapping', () => {
  it('uses app copy for known codes and the server message otherwise', () => {
    expect(errorMessage(new ApiError(0, { code: 'NETWORK_ERROR' }))).toMatch(/internet connection/);
    expect(
      errorMessage(
        new ApiError(409, { code: 'ALREADY_APPLIED', message: 'You have already applied' })
      )
    ).toBe('You have already applied');
  });

  it('shows the first field error for validation failures', () => {
    const error = new ApiError(422, {
      code: 'VALIDATION_ERROR',
      details: { dob: 'Enter a valid date of birth' },
    });
    expect(errorMessage(error)).toBe('Enter a valid date of birth');
  });

  it('falls back to plain status copy only when the server sent no message', () => {
    expect(errorMessage(new ApiError(503, {}))).toMatch(/temporarily unavailable/);
    expect(errorMessage(new ApiError(403, {}))).toMatch(/permission/);
    expect(errorMessage(new ApiError(404, {}))).toMatch(/couldn't find/);
    expect(errorMessage(new ApiError(401, {}))).toMatch(/sign in/);
    expect(errorMessage(new ApiError(403, { code: 'FORBIDDEN', message: 'Localised text' }))).toBe(
      'Localised text'
    );
  });

  it('never shows runtime errors', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(errorMessage(new TypeError('undefined is not a function'), 'Try again.')).toBe(
      'Try again.'
    );
    expect(errorMessage(new TypeError('Network request failed'))).toMatch(/internet connection/);
    spy.mockRestore();
  });

  it('includes the wait time for rate limits', () => {
    expect(
      errorMessage(new ApiError(429, { code: 'RATE_LIMITED' }, { retryAfterSeconds: 30 }))
    ).toMatch(/30/);
  });

  it('retries only transient failures', () => {
    expect(isRetryable(new ApiError(503, { code: 'MAINTENANCE' }))).toBe(true);
    expect(isRetryable(new ApiError(409, { code: 'VERSION_CONFLICT' }))).toBe(false);
  });
});
