import { z } from 'zod';

const ADULT_REQUIRED = 'You need to confirm you are 18 or older to create an inbox';

export const usernameValidation = z
  .string()
  .min(2, 'Username must be at least 2 characters')
  .max(20, 'Username must be no more than 20 characters')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username must not contain special characters');

export const signUpSchema = z.object({
  username: usernameValidation,

  // Normalised here so the form and the API agree, and so what is stored matches
  // what every later lookup searches for. See the email field in src/model/User.ts.
  email: z.string().trim().toLowerCase().email({ message: 'Invalid email address' }),
  password: z
    .string()
    .min(6, { message: 'Password must be at least 6 characters' }),

  // India's DPDP Act 2023 treats anyone under 18 as a child and requires verifiable
  // parental consent to process their data — an obligation this app cannot satisfy.
  // The affirmation is part of the shared schema, so the sign-up route rejects a
  // request that omits it even if the browser form is bypassed.
  confirmedAdult: z
    .boolean({ required_error: ADULT_REQUIRED })
    .refine((value) => value === true, { message: ADULT_REQUIRED }),
});
