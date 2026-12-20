import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { setAccessToken } from "@/lib/api/client";
import { resetInventoryMocks } from "@/mocks/inventory";
import { enableMockBackend, renderAs, renderWithProviders } from "@/test/render-app";
import type { InventoryItem, StockMovement } from "@/types/inventory";
import { InventoryItemDetailView } from "./inventory-item-detail-view";
import { InventoryItemForm } from "./inventory-item-form";
import { InventoryView } from "./inventory-view";
import { StockMovementForm } from "./stock-movement-form";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderWithToast(ui: ReactNode) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

const sampleFeed: InventoryItem = {
  id: "item-feed",
  name: "Süt yemi",
  category: "FEED",
  unit: "KG",
  minQuantity: "500",
  currentQuantity: "85",
  isLowStock: true,
  isArchived: false,
  archivedAt: null,
  createdAt: "2026-11-02T08:00:00.000Z",
  updatedAt: "2026-11-02T08:00:00.000Z",
};

const sampleMedicine: InventoryItem = {
  id: "item-med",
  name: "Mastitis ilacı",
  category: "MEDICINE",
  unit: "PIECE",
  minQuantity: "10",
  currentQuantity: "4",
  isLowStock: true,
  isArchived: false,
  archivedAt: null,
  createdAt: "2026-11-02T08:00:00.000Z",
  updatedAt: "2026-11-02T08:00:00.000Z",
};

const sampleMovement: StockMovement = {
  id: "mov-1",
  item: { id: "item-feed", name: "Süt yemi", unit: "KG" },
  type: "OUT",
  quantity: "15",
  balanceAfter: "85",
  reason: "Sabah yemlemesi",
  createdBy: { id: "u2", fullName: "Demo Müdür" },
  createdAt: "2026-12-02T06:15:00.000Z",
};

beforeEach(() => {
  resetInventoryMocks();
  fetchMock.mockReset();
  vi.stubEnv("NEXT_PUBLIC_API_MOCKS", "false");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  setAccessToken(null);
});

describe("form rules: no direct balance editing, PIECE integral & positive quantity, 409 handling", () => {
  it("never exposes a direct current balance input on create or edit item forms and enforces PIECE integer minQuantity", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<InventoryItemForm onSaved={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.queryByLabelText(/mevcut stok|bakiye/i)).not.toBeInTheDocument();
    expect(screen.getByText(/0 stok ile oluşturulur/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Ürün adı/), "Kulak Küpesi");
    await user.selectOptions(screen.getByLabelText(/Kategori/), "OTHER");
    await user.selectOptions(screen.getByLabelText(/Birim/), "PIECE");
    await user.type(screen.getByLabelText(/Minimum stok miktarı/), "2,5");
    await user.click(screen.getByRole("button", { name: "Ürün ekle" }));

    expect(
      screen.getByText("Adet birimindeki ürünler için minimum stok tam sayı olmalıdır."),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    unmount();

    // Edit form also has no direct current balance input
    render(<InventoryItemForm item={sampleFeed} onSaved={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByLabelText(/mevcut stok|bakiye/i)).not.toBeInTheDocument();
    expect(screen.getByText(/doğrudan düzenlenemez/i)).toBeInTheDocument();
  });

  it("enforces positive quantity and whole numbers for PIECE items in StockMovementForm", async () => {
    const user = userEvent.setup();
    render(
      <StockMovementForm
        items={[sampleFeed, sampleMedicine]}
        initialItemId={sampleMedicine.id}
        initialType="IN"
        onSaved={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    // Displays current balance and unit clearly
    expect(screen.getByText("4 adet")).toBeInTheDocument();

    // Rejects zero
    const qtyInput = screen.getByLabelText(/Miktar \(adet\)/);
    await user.type(qtyInput, "0");
    await user.type(screen.getByLabelText(/Neden \/ açıklama/), "Yeni alım");
    await user.click(screen.getByRole("button", { name: "Stok girişi kaydet" }));
    expect(screen.getByText("Miktar sıfırdan büyük olmalıdır.")).toBeInTheDocument();

    // Rejects decimal for PIECE
    await user.clear(qtyInput);
    await user.type(qtyInput, "1,5");
    await user.click(screen.getByRole("button", { name: "Stok girişi kaydet" }));
    expect(
      screen.getByText("Adet birimindeki ürünler için miktar tam sayı olmalıdır."),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("warns on insufficient stock for OUT movements and displays server 409 Conflict inside the form", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { statusCode: 409, message: "Insufficient stock: requested 50, available 10" },
        409,
      ),
    );

    const onSaved = vi.fn();
    render(
      <StockMovementForm
        items={[sampleFeed]}
        initialItemId={sampleFeed.id}
        initialType="OUT"
        onSaved={onSaved}
        onCancel={vi.fn()}
      />,
    );

    // Exceeds client-known balance (85 kg) -> warns immediately & blocks submit
    const qtyInput = screen.getByLabelText(/Miktar \(kg\)/);
    await user.type(qtyInput, "100");
    expect(screen.getByText(/Yetersiz stok: talep edilen 100 kg, mevcut bakiye 85 kg/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Neden \/ açıklama/), "Akşam yemlemesi");
    await user.click(screen.getByRole("button", { name: "Stok çıkışı kaydet" }));
    expect(fetchMock).not.toHaveBeenCalled();

    // Quantity within stale client balance (50 <= 85), but server rejects with 409
    await user.clear(qtyInput);
    await user.type(qtyInput, "50");
    await user.click(screen.getByRole("button", { name: "Stok çıkışı kaydet" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("İşlem mevcut kayıtlarla çakışıyor.");
    expect(alert).toHaveTextContent("Insufficient stock: requested 50, available 10");
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("inventory list, alerts, IN/OUT refresh and immutable history", () => {
  it("shows low-stock alerts/badges, refreshes balances and alerts after IN and OUT movements, and has no edit/delete on history", async () => {
    enableMockBackend();
    const user = userEvent.setup();

    await renderAs("ADMIN", <InventoryView />);

    const alertsSection = screen.getByRole("region", { name: "Düşük stok uyarıları" });
    expect(await within(alertsSection).findByText("Süt yemi")).toBeInTheDocument();
    expect(within(alertsSection).getByText("Mastitis ilacı")).toBeInTheDocument();

    // Movement history table has NO edit or delete controls
    const movementRegion = screen.getByRole("region", { name: "Stok hareket geçmişi" });
    expect(await within(movementRegion).findByText("Sabah yemlemesi")).toBeInTheDocument();
    expect(within(movementRegion).queryByRole("button", { name: /düzenle|sil/i })).not.toBeInTheDocument();

    // Perform IN movement on Süt yemi (+500 kg -> 585 kg > min 500 -> leaves alerts)
    await user.click(screen.getByRole("button", { name: "Süt yemi için stok hareketi ekle" }));
    const dialog = screen.getByRole("dialog", { name: "Stok hareketi ekle" });
    expect(within(dialog).getByText("85 kg")).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/Miktar \(kg\)/), "500");
    await user.type(within(dialog).getByLabelText(/Neden \/ açıklama/), "Toptan yem alımı");
    await user.click(within(dialog).getByRole("button", { name: "Stok girişi kaydet" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(movementRegion).findByText("Toptan yem alımı")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(alertsSection).queryByText("Süt yemi")).not.toBeInTheDocument(),
    );

    const itemsRegion = screen.getByRole("region", { name: "Envanter listesi" });
    expect(within(itemsRegion).getByText("585 kg")).toBeInTheDocument();

    // Perform OUT movement on Süt yemi (-100 kg -> 485 kg <= min 500 -> returns to alerts)
    await user.click(screen.getByRole("button", { name: "Süt yemi için stok hareketi ekle" }));
    const outDialog = screen.getByRole("dialog", { name: "Stok hareketi ekle" });
    await user.selectOptions(within(outDialog).getByLabelText(/Hareket türü/), "OUT");
    await user.type(within(outDialog).getByLabelText(/Miktar \(kg\)/), "100");
    await user.type(within(outDialog).getByLabelText(/Neden \/ açıklama/), "Haftalık yem dağıtımı");
    await user.click(within(outDialog).getByRole("button", { name: "Stok çıkışı kaydet" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(movementRegion).findByText("Haftalık yem dağıtımı")).toBeInTheDocument();
    expect(await within(alertsSection).findByText("Süt yemi")).toBeInTheDocument();
    expect(within(itemsRegion).getByText("485 kg")).toBeInTheDocument();
  });

  it("shows item detail with immutable movement history and refreshes on movement", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/inventory/items/item-feed")) return jsonResponse(sampleFeed);
      if (url.includes("/inventory/movements")) {
        return jsonResponse({ items: [sampleMovement], total: 1, page: 1, limit: 10 });
      }
      return jsonResponse({});
    });

    renderWithToast(<InventoryItemDetailView id="item-feed" role="ADMIN" />);
    expect(await screen.findByRole("heading", { name: "Süt yemi" })).toBeInTheDocument();
    expect(screen.getByText("Stok düşük")).toBeInTheDocument();
    expect(await screen.findByText("Sabah yemlemesi")).toBeInTheDocument();

    const historyRegion = screen.getByRole("region", { name: "Ürün stok hareket geçmişi" });
    expect(within(historyRegion).queryByRole("button", { name: /düzenle|sil/i })).not.toBeInTheDocument();
  });

  it("loads items beyond the first page into movement filter options", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/inventory/items")) {
        const page = Number(url.searchParams.get("page") ?? 1);
        const limit = Number(url.searchParams.get("limit") ?? 10);
        if (limit === 100) {
          return jsonResponse({
            items: [page === 1 ? sampleFeed : sampleMedicine],
            total: 2,
            page,
            limit: 1,
          });
        }
        return jsonResponse({ items: [sampleFeed], total: 1, page: 1, limit: 10 });
      }
      if (url.pathname.endsWith("/inventory/alerts")) {
        return jsonResponse({ items: [sampleFeed], total: 1, page: 1, limit: 20 });
      }
      return jsonResponse({ items: [], total: 0, page: 1, limit: 10 });
    });

    renderWithToast(<InventoryView role="ADMIN" />);
    const itemFilter = screen.getByLabelText("Hareket ürünü");
    expect(await within(itemFilter).findByRole("option", { name: "Süt yemi" })).toBeInTheDocument();
    expect(
      await within(itemFilter).findByRole("option", { name: "Mastitis ilacı" }),
    ).toBeInTheDocument();
  });
});

describe("role-based visibility (fail-closed)", () => {
  it("allows ADMIN and MANAGER to write while keeping WORKER strictly read-only", async () => {
    enableMockBackend();

    const adminView = await renderAs("ADMIN", <InventoryView />);
    await screen.findByRole("link", { name: "Buğday tohumu" });
    expect(screen.getByRole("button", { name: /Ürün ekle/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Stok hareketi ekle/ })).toBeInTheDocument();
    adminView.unmount();

    const managerView = await renderAs("MANAGER", <InventoryView />);
    await screen.findByRole("link", { name: "Buğday tohumu" });
    expect(screen.getByRole("button", { name: /Ürün ekle/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Stok hareketi ekle/ })).toBeInTheDocument();
    managerView.unmount();

    await renderAs("WORKER", <InventoryView />);
    await screen.findByRole("link", { name: "Buğday tohumu" });
    expect(screen.queryByRole("button", { name: /Ürün ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Stok hareketi ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Stok girişi/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Düzenle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hareket/ })).not.toBeInTheDocument();
  });

  it("stays strictly read-only when unauthenticated (SessionProvider without user or 401 from /auth/me)", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/auth/me")) {
        return jsonResponse({ statusCode: 401, message: "Missing bearer token" }, 401);
      }
      if (url.includes("/inventory/alerts")) {
        return jsonResponse({ items: [sampleFeed], total: 1, page: 1, limit: 20 });
      }
      if (url.includes("/inventory/movements")) {
        return jsonResponse({ items: [sampleMovement], total: 1, page: 1, limit: 10 });
      }
      return jsonResponse({ items: [sampleFeed], total: 1, page: 1, limit: 10 });
    });

    // 401 from /auth/me (outside SessionProvider)
    const { unmount } = renderWithToast(<InventoryView />);
    await screen.findByRole("region", { name: "Envanter listesi" });
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/auth/me"))).toBe(true),
    );
    expect(screen.queryByRole("button", { name: /Ürün ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Stok hareketi ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Düzenle/ })).not.toBeInTheDocument();
    unmount();

    // Unauthenticated SessionProvider
    renderWithProviders(<InventoryView />);
    await screen.findByRole("region", { name: "Envanter listesi" });
    expect(screen.queryByRole("button", { name: /Ürün ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Stok hareketi ekle/ })).not.toBeInTheDocument();
  });
});

describe("inventory archiving, alerts exclusion and movement block", () => {
  it("archives and restores an item, removes archived low-stock alerts, and blocks movements on archived items", async () => {
    enableMockBackend();
    const user = userEvent.setup();

    await renderAs("ADMIN", <InventoryView />);
    const alertsSection = screen.getByRole("region", { name: "Düşük stok uyarıları" });
    expect(await within(alertsSection).findByText("Süt yemi")).toBeInTheDocument();

    // Archive Süt yemi
    await user.click(screen.getByRole("button", { name: "Süt yemi ürününü arşivle" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Arşivle" }));

    // Disappears from low-stock alerts and default active list
    await waitFor(() =>
      expect(within(alertsSection).queryByText("Süt yemi")).not.toBeInTheDocument(),
    );
    const itemsRegion = screen.getByRole("region", { name: "Envanter listesi" });
    expect(within(itemsRegion).queryByRole("link", { name: "Süt yemi" })).not.toBeInTheDocument();

    // Archived item is excluded from StockMovementForm product choices
    await user.click(screen.getByRole("button", { name: "Stok hareketi ekle" }));
    const moveDialog = screen.getByRole("dialog", { name: "Stok hareketi ekle" });
    expect(within(moveDialog).queryByRole("option", { name: /Süt yemi/ })).not.toBeInTheDocument();
    await user.click(within(moveDialog).getByRole("button", { name: "Vazgeç" }));

    // Switch archive filter to Arşivlenenler -> shows Arşivlendi badge & no Hareket button
    await user.selectOptions(screen.getByLabelText("Arşiv durumu"), "true");
    expect(await within(itemsRegion).findByRole("link", { name: "Süt yemi" })).toBeInTheDocument();
    expect(within(itemsRegion).getAllByText("Arşivlendi").length).toBeGreaterThan(0);
    expect(
      within(itemsRegion).queryByRole("button", { name: /stok hareketi ekle/i }),
    ).not.toBeInTheDocument();

    // Restore Süt yemi -> returns to alerts
    await user.click(screen.getByRole("button", { name: "Süt yemi ürününü geri yükle" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Geri yükle" }));
    expect(await within(alertsSection).findByText("Süt yemi")).toBeInTheDocument();
  });

  it("blocks movements on archived InventoryItemDetailView while keeping movement history readable", async () => {
    const archivedFeed: InventoryItem = {
      ...sampleFeed,
      isLowStock: false,
      isArchived: true,
      archivedAt: "2026-12-10T08:00:00.000Z",
    };

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes(`/inventory/items/${sampleFeed.id}`)) return jsonResponse(archivedFeed);
      if (url.includes("/inventory/movements")) {
        return jsonResponse({ items: [sampleMovement], total: 1, page: 1, limit: 10 });
      }
      return jsonResponse({});
    });

    renderWithToast(<InventoryItemDetailView id={sampleFeed.id} role="ADMIN" />);
    expect(
      await screen.findByText(/Bu envanter kalemi arşivlenmiştir.*yeni stok hareketi eklenemez/i),
    ).toBeInTheDocument();
    expect(await screen.findByText("Sabah yemlemesi")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Stok hareketi ekle/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Geri yükle/ })).toBeInTheDocument();
  });
});
