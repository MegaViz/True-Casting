import { createUseFieldErrors } from '@truecasting/validation';
import { useState } from 'react';

/** Live field validation for forms; see packages/validation. */
export const useFieldErrors = createUseFieldErrors(useState);
