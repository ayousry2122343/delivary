import { createId, isCuid } from '@paralleldrive/cuid2';

export const generateId = (): string => createId();
export const isValidId = (s: string): boolean => isCuid(s);
