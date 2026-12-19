export function isSafeImageUrl(raw: string | null | undefined): boolean {
  const value = String(raw || '').trim();
  if (!value) return false;
  if (value.startsWith('/') && !value.startsWith('//')) {
    return !/[\r\n\0]/.test(value);
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function safeImageSrc(raw: string | null | undefined): string {
  const value = String(raw || '').trim();
  return isSafeImageUrl(value) ? value : '';
}

export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  const value = String(raw || '').trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function safeExternalUrl(raw: string | null | undefined, fallback: string): string {
  const value = String(raw || '').trim();
  return isSafeHttpUrl(value) ? value : fallback;
}
