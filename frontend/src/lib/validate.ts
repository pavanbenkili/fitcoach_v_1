/** Shared client-side form rules used across auth, profile, onboarding, and builders. */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateName(value: string, label = 'Name'): string | null {
  const v = value.trim();
  if (!v) return `Enter your ${label.toLowerCase()}.`;
  if (v.length < 2) return `${label} must be at least 2 characters.`;
  if (v.length > 60) return `${label} must be 60 characters or less.`;
  return null;
}

export function validateEmail(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (!v) return 'Enter your email.';
  if (v.length > 120) return 'Email is too long.';
  if (!EMAIL_RE.test(v)) return 'Enter a valid email address.';
  return null;
}

export function validatePassword(
  value: string,
  opts: { label?: string; min?: number; required?: boolean } = {},
): string | null {
  const label = opts.label ?? 'Password';
  const min = opts.min ?? 8;
  if (!value) return opts.required === false ? null : `Enter your ${label.toLowerCase()}.`;
  if (value.length < min) return `${label} must be at least ${min} characters.`;
  if (value.length > 128) return `${label} is too long.`;
  return null;
}

export function validateNewPassword(
  value: string,
  current?: string,
  opts: { label?: string } = {},
): string | null {
  const label = opts.label ?? 'New password';
  const base = validatePassword(value, { label, min: 8 });
  if (base) return base;
  if (current && value === current) return `${label} must be different from the current one.`;
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return 'Use letters and at least one number.';
  }
  return null;
}

export function validatePlanName(value: string): string | null {
  const v = value.trim();
  if (v.length < 2) return 'Give your plan a name (at least 2 characters).';
  if (v.length > 80) return 'Plan name must be 80 characters or less.';
  return null;
}

export function validateAge(value: string): string | null {
  if (!value.trim()) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) return 'Age must be a whole number.';
  if (n < 13 || n > 100) return 'Age must be between 13 and 100.';
  return null;
}

export function validateExerciseName(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Enter an exercise name.';
  if (v.length < 2) return 'Name must be at least 2 characters.';
  if (v.length > 80) return 'Name must be 80 characters or less.';
  return null;
}

/** Ring style when a field has an error. */
export function inputErrorClass(error?: string | null): string {
  return error ? 'ring-danger focus:ring-danger' : '';
}
