const MESSAGES: Record<number, string> = {
  0: "Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.",
  400: "Gönderilen bilgiler geçersiz. Alanları kontrol edin.",
  401: "Oturumunuz geçersiz veya süresi dolmuş. Yeniden giriş yapın.",
  403: "Bu işlem için yetkiniz yok.",
  404: "Aradığınız kayıt bulunamadı.",
  409: "İşlem mevcut kayıtlarla çakışıyor.",
  429: "Çok fazla giriş denemesi yapıldı. Lütfen biraz bekleyip yeniden deneyin.",
};

/** Exact backend messages that deserve a clearer text than their status alone gives. */
const TRANSLATIONS: Record<string, string> = {
  "Invalid email or password": "E-posta veya şifre hatalı ya da hesabınız pasif.",
  "Email is already in use": "Bu e-posta adresi başka bir kullanıcıda kayıtlı.",
  "At least one active ADMIN is required": "Sistemde en az bir aktif yönetici kalmalı.",
  "You can only access tasks assigned to you":
    "Yalnızca size atanan görevlere erişebilirsiniz.",
  "Unit cannot be changed after stock movements have been recorded":
    "Stok hareketi bulunan ürünün birimi değiştirilemez.",
  "Field is archived and cannot be used for new records":
    "Arşivlenmiş tarla üzerinde yeni ekim veya hasat kaydı oluşturulamaz.",
  "Crop type is archived and cannot be used for new records":
    "Arşivlenmiş ürün türü ile yeni ekim oluşturulamaz.",
  "Inventory item is archived and cannot be used for new records":
    "Arşivlenmiş envanter kalemi için yeni stok hareketi eklenemez.",
  "This field has an active planting (PLANTED or GROWING); harvest or cancel it first":
    "Bu tarlada aktif bir ekim (Ekildi veya Büyüyor) bulunuyor; önce hasat edin veya ekimi iptal edin.",
};

/**
 * Failed API call. `message` is Turkish and safe to show. `details` holds the
 * server's own (English) messages that have no translation above, so showing
 * both never says the same thing twice. `status` is 0 when no response arrived.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly details: string[];

  constructor(status: number, serverMessages: string[] = []) {
    const translated = serverMessages.map((m) => TRANSLATIONS[m]).filter(Boolean);
    super(
      translated.length > 0
        ? translated.join(" ")
        : (MESSAGES[status] ?? "Beklenmeyen bir hata oluştu. Yeniden deneyin."),
    );
    this.name = "ApiError";
    this.status = status;
    this.details = serverMessages.filter((m) => !TRANSLATIONS[m]);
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
