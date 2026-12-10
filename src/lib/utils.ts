export type ClassValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ClassValue[];

export function cn(...inputs: ClassValue[]): string {
  const classes: string[] = [];
  for (const item of inputs) {
    if (!item) continue;
    if (Array.isArray(item)) {
      const nested = cn(...item);
      if (nested) classes.push(nested);
    } else if (typeof item === 'string' || typeof item === 'number') {
      classes.push(String(item));
    }
  }
  return classes.join(' ');
}
