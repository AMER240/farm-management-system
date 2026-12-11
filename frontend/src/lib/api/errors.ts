const MESSAGES: Record<number, string> = {
  0: "Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.",
  400: "Gönderilen bilgiler geçersiz. Alanları kontrol edin.",
  401: "Oturumunuz geçersiz veya süresi dolmuş. Yeniden giriş yapın.",
  403: "Bu işlem için yetkiniz yok.",
  404: "Aradığınız kayıt bulunamadı.",
  409: "İşlem mevcut kayıtlarla çakışıyor.",
};

/**
 * Failed API call. `message` is Turkish and safe to show; `details` holds the
 * server's own (English) messages. `status` is 0 when no response arrived.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly details: string[];

  constructor(status: number, details: string[] = []) {
    super(MESSAGES[status] ?? "Beklenmeyen bir hata oluştu. Yeniden deneyin.");
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

/** Nest sends `message` as a string, or as a string[] for validation errors. */
export function parseErrorDetails(body: unknown): string[] {
  if (typeof body !== "object" || body === null || !("message" in body)) return [];
  const { message } = body;
  if (typeof message === "string") return [message];
  if (Array.isArray(message)) return message.filter((m) => typeof m === "string");
  return [];
}

/** Turns anything caught around an API call into text for the user. */
export function getErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : new ApiError(-1).message;
}
