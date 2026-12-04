export interface MappedFirebaseError {
  message: string;
  code: string;
}

export function extractFirebaseErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code: unknown }).code);
  }
  return 'firestore/unknown';
}

export function mapFirestoreError(err: unknown, fallbackMessage: string): MappedFirebaseError {
  const code = extractFirebaseErrorCode(err);

  if (code === 'resource-exhausted' || code === 'firestore/resource-exhausted') {
    return {
      message: 'المتجر عليه ضغط دلوقتي. جرّب بعد شوية.',
      code,
    };
  }

  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return {
      message: 'تعذر تنفيذ العملية لعدم كفاية الصلاحيات.',
      code,
    };
  }

  if (code === 'unavailable' || code === 'firestore/unavailable') {
    return {
      message: 'تعذر الاتصال بقاعدة البيانات. تأكد من الإنترنت وحاول مرة أخرى.',
      code,
    };
  }

  return {
    message: fallbackMessage,
    code,
  };
}
