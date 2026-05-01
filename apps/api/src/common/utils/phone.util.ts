const COUNTRY_PHONE_PREFIXES: Record<string, string> = {
  EG: '+20',
  SA: '+966',
  AE: '+971',
};

export class InvalidPhoneError extends Error {
  constructor(phone: string) {
    super(`Invalid phone format: ${phone}`);
    this.name = 'InvalidPhoneError';
  }
}

/**
 * Normalize phone to E.164 format.
 * Accepts: +20 1xxx, 0020 1xxx, 0 1xxx (with country fallback), 1xxx (with country fallback)
 * Returns: +201xxxxxxxxx (no spaces, no dashes)
 */
export function normalizePhone(input: string, defaultCountryCode?: string): string {
  let phone = input.replace(/[\s\-()]/g, '');
  if (phone.startsWith('00')) phone = '+' + phone.slice(2);
  if (phone.startsWith('+')) {
    if (!/^\+\d{8,15}$/.test(phone)) throw new InvalidPhoneError(input);
    return phone;
  }
  if (defaultCountryCode && COUNTRY_PHONE_PREFIXES[defaultCountryCode]) {
    const prefix = COUNTRY_PHONE_PREFIXES[defaultCountryCode];
    let local = phone;
    if (local.startsWith('0')) local = local.slice(1);
    const candidate = prefix + local;
    if (!/^\+\d{8,15}$/.test(candidate)) throw new InvalidPhoneError(input);
    return candidate;
  }
  throw new InvalidPhoneError(input);
}
