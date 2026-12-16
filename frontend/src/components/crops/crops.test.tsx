import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { setAccessToken } from "@/lib/api/client";
import { enableMockBackend, renderAs, renderWithProviders } from "@/test/render-app";
import type { CropType, Field, Harvest, Planting } from "@/types/crops";
import { CropTypeForm } from "./crop-type-form";
import { CropTypesView } from "./crop-types-view";
import { FieldDetailView } from "./field-detail-view";
import { FieldForm } from "./field-form";
import { FieldsView } from "./fields-view";
import { HarvestForm } from "./harvest-form";
import { PlantingDetailView } from "./planting-detail-view";
import { PlantingCreateForm } from "./planting-form";
import { PlantingsView } from "./plantings-view";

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

const sampleField: Field = {
  id: "field-1",
  name: "Kuzey Tarla",
  area: "12.5",
  location: "Orman sınırı",
  activePlanting: {
    id: "planting-1",
    cropTypeName: "Buğday",
    status: "GROWING",
    plantingDate: "2026-10-20",
    expectedHarvestDate: "2027-06-17",
  },
  isArchived: false,
  archivedAt: null,
  createdAt: "2026-11-02T08:00:00.000Z",
  updatedAt: "2026-11-02T08:00:00.000Z",
};

const sampleCropType: CropType = {
  id: "crop-1",
  name: "Buğday",
  expectedGrowthDays: 240,
  isArchived: false,
  archivedAt: null,
  createdAt: "2026-11-02T08:00:00.000Z",
  updatedAt: "2026-11-02T08:00:00.000Z",
};

const samplePlanting: Planting = {
  id: "planting-1",
  field: { id: "field-1", name: "Kuzey Tarla" },
  cropType: { id: "crop-1", name: "Buğday" },
  plantingDate: "2026-10-20",
  expectedHarvestDate: "2027-06-17",
  status: "GROWING",
  notes: "İlk ekim",
  harvestCount: 1,
  totalHarvestKg: "1000",
  createdAt: "2026-11-02T08:00:00.000Z",
  updatedAt: "2026-11-02T08:00:00.000Z",
};

const cancelledPlanting: Planting = {
  ...samplePlanting,
  id: "planting-cancelled",
  status: "CANCELLED",
  harvestCount: 0,
  totalHarvestKg: "0",
};

const sampleHarvest: Harvest = {
  id: "harvest-1",
  plantingId: "planting-1",
  quantity: "1000",
  unit: "KG",
  harvestDate: "2026-11-10",
  notes: "İlk biçim",
  createdAt: "2026-11-10T12:00:00.000Z",
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubEnv("NEXT_PUBLIC_API_MOCKS", "false");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  setAccessToken(null);
});

describe("form validations and in-modal 409 conflict handling", () => {
  it("validates positive decimal area on FieldForm and submits exact decimal string", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...sampleField, id: "field-new", name: "Yeni Tarla", area: "14.5" }, 201));

    render(<FieldForm onSaved={onSaved} onCancel={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Tarla ekle" }));
    expect(screen.getByText("Tarla adı zorunludur.")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Tarla adı/), "Yeni Tarla");
    await user.type(screen.getByLabelText(/Alan \(hektar\)/), "0");
    await user.click(screen.getByRole("button", { name: "Tarla ekle" }));
    expect(screen.getByText("Değer sıfırdan büyük olmalıdır.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    const areaInput = screen.getByLabelText(/Alan \(hektar\)/);
    await user.clear(areaInput);
    await user.type(areaInput, "14,5");
    await user.click(screen.getByRole("button", { name: "Tarla ekle" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledWith(
      "http://api.test/api/v1/fields",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Yeni Tarla", area: "14.5" }),
      }),
    );
  });

  it("validates positive integer growth days on CropTypeForm", async () => {
    const user = userEvent.setup();
    render(<CropTypeForm onSaved={vi.fn()} onCancel={vi.fn()} />);

    await user.type(screen.getByLabelText(/Ürün türü adı/), "Arpa");
    await user.type(screen.getByLabelText(/Beklenen yetişme süresi/), "12.5");
    await user.click(screen.getByRole("button", { name: "Ürün türü ekle" }));
    expect(screen.getByText("Yetişme süresi pozitif bir tam sayı olmalıdır.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    const daysInput = screen.getByLabelText(/Beklenen yetişme süresi/);
    await user.clear(daysInput);
    await user.type(daysInput, "0");
    await user.click(screen.getByRole("button", { name: "Ürün türü ekle" }));
    expect(screen.getByText("Yetişme süresi en az 1 gün olmalıdır.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("validates expectedHarvestDate >= plantingDate and shows 409 overlap inside modal", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/fields")) {
        return jsonResponse({ items: [sampleField], total: 1, page: 1, limit: 100 });
      }
      if (url.includes("/crop-types")) {
        return jsonResponse({ items: [sampleCropType], total: 1, page: 1, limit: 100 });
      }
      if (url.includes("/plantings") && init?.method === "POST") {
        return jsonResponse(
          {
            statusCode: 409,
            message: "This field already has an active planting (PLANTED or GROWING)",
          },
          409,
        );
      }
      return jsonResponse({});
    });

    const onSaved = vi.fn();
    render(<PlantingCreateForm onSaved={onSaved} onCancel={vi.fn()} />);

    const fieldSelect = await screen.findByLabelText(/Tarla/);
    await waitFor(() => expect(within(fieldSelect).getByText("Kuzey Tarla")).toBeInTheDocument());

    await user.selectOptions(fieldSelect, "field-1");
    await user.selectOptions(screen.getByLabelText(/Ürün türü/), "crop-1");

    const plantingDateInput = screen.getByLabelText(/Ekim tarihi/);
    const expectedDateInput = screen.getByLabelText(/Beklenen hasat tarihi/);
    await user.clear(plantingDateInput);
    await user.type(plantingDateInput, "2026-06-10");
    await user.type(expectedDateInput, "2026-06-01");
    await user.click(screen.getByRole("button", { name: "Ekim oluştur" }));

    expect(
      screen.getByText("Beklenen hasat tarihi ekim tarihinden önce olamaz."),
    ).toBeInTheDocument();

    // Fix date so request goes through and triggers 409 Conflict
    await user.clear(expectedDateInput);
    await user.type(expectedDateInput, "2026-10-01");
    await user.click(screen.getByRole("button", { name: "Ekim oluştur" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("İşlem mevcut kayıtlarla çakışıyor.");
    expect(alert).toHaveTextContent("already has an active planting");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("validates harvest quantity/date and shows 409 error in modal for cancelled planting", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { statusCode: 409, message: "Cannot record a harvest for a cancelled planting" },
        409,
      ),
    );

    const onSaved = vi.fn();
    render(<HarvestForm planting={cancelledPlanting} onSaved={onSaved} onCancel={vi.fn()} />);

    await user.type(screen.getByLabelText(/Miktar \(kg\)/), "0");
    await user.click(screen.getByRole("button", { name: "Hasat ekle" }));
    expect(screen.getByText("Değer sıfırdan büyük olmalıdır.")).toBeInTheDocument();

    const qtyInput = screen.getByLabelText(/Miktar \(kg\)/);
    await user.clear(qtyInput);
    await user.type(qtyInput, "250,5");

    const dateInput = screen.getByLabelText(/Hasat tarihi/);
    await user.clear(dateInput);
    await user.type(dateInput, "2026-10-01"); // before plantingDate 2026-10-20
    await user.click(screen.getByRole("button", { name: "Hasat ekle" }));
    expect(screen.getByText("Hasat tarihi ekim tarihinden önce olamaz.")).toBeInTheDocument();

    // Fix date -> triggers 409 from server
    await user.clear(dateInput);
    await user.type(dateInput, "2026-11-01");
    await user.click(screen.getByRole("button", { name: "Hasat ekle" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("İşlem mevcut kayıtlarla çakışıyor.");
    expect(alert).toHaveTextContent("cancelled planting");
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("filters and pagination", () => {
  it("includes fields and crop types beyond the first page in planting filters", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/plantings")) {
        return jsonResponse({ items: [], total: 0, page: 1, limit: 10 });
      }
      const page = Number(url.searchParams.get("page") ?? 1);
      const field = url.pathname.endsWith("/fields");
      const items = Array.from({ length: page === 1 ? 100 : 1 }, (_, index) => {
        const id = String((page - 1) * 100 + index + 1);
        return { ...(field ? sampleField : sampleCropType), id, name: (field ? "Tarla " : "Ürün ") + id };
      });
      return jsonResponse({ items, page, total: 101, limit: 100 });
    });

    renderWithToast(<PlantingsView role="WORKER" />);
    expect(await screen.findByRole("option", { name: "Tarla 101" })).toBeInTheDocument();
    expect(await screen.findByRole("option", { name: "Ürün 101" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Tarla 1" })).toBeInTheDocument();
  });

  it("filters plantings by field, status, and date range and sends query parameters", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/fields")) {
        return jsonResponse({ items: [sampleField], total: 1, page: 1, limit: 100 });
      }
      if (url.includes("/crop-types")) {
        return jsonResponse({ items: [sampleCropType], total: 1, page: 1, limit: 100 });
      }
      return jsonResponse({ items: [samplePlanting], total: 1, page: 1, limit: 10 });
    });

    renderWithToast(<PlantingsView role="ADMIN" />);
    await screen.findByRole("link", { name: "Kuzey Tarla" });

    await user.selectOptions(screen.getByLabelText("Tarla"), "field-1");
    await user.selectOptions(screen.getByLabelText("Durum"), "GROWING");

    await waitFor(() => {
      const calledPlantingsUrls = fetchMock.mock.calls
        .map(([url]) => String(url))
        .filter((u) => u.includes("/plantings"));
      expect(
        calledPlantingsUrls.some(
          (u) => u.includes("fieldId=field-1") && u.includes("status=GROWING"),
        ),
      ).toBe(true);
    });

    // Valid date range sends from & to query parameters
    const fromInput = screen.getByLabelText("Başlangıç tarihi");
    const toInput = screen.getByLabelText("Bitiş tarihi");
    await user.type(fromInput, "2026-10-01");
    await user.type(toInput, "2026-11-01");

    await waitFor(() => {
      const calledPlantingsUrls = fetchMock.mock.calls
        .map(([url]) => String(url))
        .filter((u) => u.includes("/plantings"));
      expect(
        calledPlantingsUrls.some(
          (u) => u.includes("from=2026-10-01") && u.includes("to=2026-11-01"),
        ),
      ).toBe(true);
    });

    // Invalid date range shows inline error
    await user.clear(fromInput);
    await user.type(fromInput, "2026-11-15");
    expect(screen.getByLabelText("Bitiş tarihi")).toBeInvalid();

    // Clear filters resets everything
    await user.click(screen.getByRole("button", { name: "Filtreleri temizle" }));
    expect(screen.getByLabelText("Tarla")).toHaveValue("");
    expect(screen.getByLabelText("Durum")).toHaveValue("");
    expect(fromInput).toHaveValue("");
    expect(toInput).toHaveValue("");
  });

  it("paginates fields list", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      const page = Number(url.searchParams.get("page") ?? 1);
      return jsonResponse({
        items: [{ ...sampleField, id: `field-p${page}`, name: `Tarla Sayfa ${page}` }],
        total: 15,
        page,
        limit: 10,
      });
    });

    renderWithToast(<FieldsView role="MANAGER" />);
    expect(await screen.findByRole("link", { name: "Tarla Sayfa 1" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sonraki" }));
    expect(await screen.findByRole("link", { name: "Tarla Sayfa 2" })).toBeInTheDocument();
  });
});

describe("role-based UI visibility", () => {
  it("hides write actions for WORKER across fields, crop types, plantings and details", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/fields/field-1")) return jsonResponse(sampleField);
      if (url.includes("/fields")) {
        return jsonResponse({ items: [sampleField], total: 1, page: 1, limit: 10 });
      }
      if (url.includes("/crop-types")) {
        return jsonResponse({ items: [sampleCropType], total: 1, page: 1, limit: 10 });
      }
      if (url.includes("/plantings/planting-1/harvests")) {
        return jsonResponse({ items: [sampleHarvest], total: 1, page: 1, limit: 10 });
      }
      if (url.includes("/plantings/planting-1")) return jsonResponse(samplePlanting);
      if (url.includes("/plantings")) {
        return jsonResponse({ items: [samplePlanting], total: 1, page: 1, limit: 10 });
      }
      return jsonResponse({});
    });

    const { unmount: unmountFields } = renderWithToast(<FieldsView role="WORKER" />);
    await screen.findByRole("link", { name: "Kuzey Tarla" });
    expect(screen.queryByRole("button", { name: /Tarla ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /düzenle/i })).not.toBeInTheDocument();
    unmountFields();

    const { unmount: unmountFieldDetail } = renderWithToast(
      <FieldDetailView id="field-1" role="WORKER" />,
    );
    await screen.findByRole("heading", { name: "Kuzey Tarla" });
    expect(screen.queryByRole("button", { name: /Tarlayı düzenle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Yeni ekim/ })).not.toBeInTheDocument();
    unmountFieldDetail();

    const { unmount: unmountCrops } = renderWithToast(<CropTypesView role="WORKER" />);
    await screen.findByText("Buğday");
    expect(screen.queryByRole("button", { name: /Ürün türü ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /düzenle/i })).not.toBeInTheDocument();
    unmountCrops();

    const { unmount: unmountPlantings } = renderWithToast(<PlantingsView role="WORKER" />);
    await screen.findByRole("link", { name: "Kuzey Tarla" });
    expect(screen.queryByRole("button", { name: /Yeni ekim/ })).not.toBeInTheDocument();
    unmountPlantings();

    renderWithToast(<PlantingDetailView id="planting-1" role="WORKER" />);
    await screen.findByText("1.000 kg");
    expect(screen.queryByRole("button", { name: /Ekimi düzenle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hasat ekle/ })).not.toBeInTheDocument();
  });

  it("derives read-only mode automatically from /auth/me when signed in as WORKER", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/auth/me")) {
        return jsonResponse({
          id: "u3",
          name: "Demo Çalışan",
          email: "worker@farm.local",
          role: "WORKER",
          active: true,
        });
      }
      return jsonResponse({ items: [sampleCropType], total: 1, page: 1, limit: 10 });
    });

    renderWithToast(<CropTypesView />);
    await screen.findByText("Buğday");
    expect(screen.queryByRole("button", { name: /Ürün türü ekle/ })).not.toBeInTheDocument();
  });

  it("stays fail-closed (read-only) when /auth/me returns 401 or when SessionProvider has no user", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/auth/me")) {
        return jsonResponse({ statusCode: 401, message: "Missing bearer token" }, 401);
      }
      if (url.includes("/fields")) {
        return jsonResponse({ items: [sampleField], total: 1, page: 1, limit: 10 });
      }
      return jsonResponse({ items: [sampleCropType], total: 1, page: 1, limit: 10 });
    });

    const { unmount } = renderWithToast(<FieldsView />);
    await screen.findByRole("link", { name: "Kuzey Tarla" });
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes("/auth/me")),
      ).toBe(true),
    );
    expect(screen.queryByRole("button", { name: /Tarla ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /düzenle/i })).not.toBeInTheDocument();
    unmount();

    // Inside SessionProvider without a signed-in user: also strictly read-only
    renderWithProviders(<FieldsView />);
    await screen.findByRole("link", { name: "Kuzey Tarla" });
    expect(screen.queryByRole("button", { name: /Tarla ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /düzenle/i })).not.toBeInTheDocument();
  });

  it("uses FE-02 session role: ADMIN and MANAGER see write controls while WORKER is read-only", async () => {
    enableMockBackend();

    const adminView = await renderAs("ADMIN", <FieldsView />);
    await screen.findByRole("link", { name: "Değirmen Altı" });
    expect(screen.getByRole("button", { name: /Tarla ekle/ })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Değirmen Altı tarlasını düzenle" }),
    ).toBeInTheDocument();
    adminView.unmount();

    const managerView = await renderAs("MANAGER", <FieldsView />);
    await screen.findByRole("link", { name: "Değirmen Altı" });
    expect(screen.getByRole("button", { name: /Tarla ekle/ })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Değirmen Altı tarlasını düzenle" }),
    ).toBeInTheDocument();
    managerView.unmount();

    await renderAs("WORKER", <FieldsView />);
    await screen.findByRole("link", { name: "Değirmen Altı" });
    expect(screen.queryByRole("button", { name: /Tarla ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /düzenle/i })).not.toBeInTheDocument();
  });
});

describe("cancelled planting detail view", () => {
  it("hides all harvest-add actions on a CANCELLED planting even for ADMIN", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/plantings/planting-cancelled/harvests")) {
        return jsonResponse({ items: [], total: 0, page: 1, limit: 10 });
      }
      if (url.includes("/plantings/planting-cancelled")) {
        return jsonResponse(cancelledPlanting);
      }
      return jsonResponse({});
    });

    renderWithToast(<PlantingDetailView id="planting-cancelled" role="ADMIN" />);
    expect(
      await screen.findByText(/Bu ekim iptal edilmiştir/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ekimi düzenle/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hasat ekle/ })).not.toBeInTheDocument();
  });
});

describe("harvest history preservation and refetch", () => {
  it("preserves prior harvests and refetches both planting and harvest list after adding a harvest", async () => {
    const user = userEvent.setup();
    let currentPlanting: Planting = { ...samplePlanting };
    const currentHarvests: Harvest[] = [sampleHarvest];

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/fields/field-1")) return jsonResponse(sampleField);
      if (url.endsWith("/plantings/planting-1/harvests") && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as {
          quantity: string;
          harvestDate: string;
          notes?: string;
        };
        const created: Harvest = {
          id: "harvest-2",
          plantingId: "planting-1",
          quantity: body.quantity,
          unit: "KG",
          harvestDate: body.harvestDate,
          notes: body.notes ?? null,
          createdAt: "2026-11-20T12:00:00.000Z",
        };
        currentHarvests.unshift(created);
        currentPlanting = {
          ...currentPlanting,
          status: "HARVESTED",
          harvestCount: 2,
          totalHarvestKg: "1450.5",
        };
        return jsonResponse(created, 201);
      }
      if (url.includes("/plantings/planting-1/harvests")) {
        return jsonResponse({
          items: currentHarvests,
          total: currentHarvests.length,
          page: 1,
          limit: 10,
        });
      }
      if (url.includes("/plantings/planting-1")) {
        return jsonResponse(currentPlanting);
      }
      return jsonResponse({});
    });

    renderWithToast(<PlantingDetailView id="planting-1" role="ADMIN" />);
    expect(await screen.findByText("İlk biçim")).toBeInTheDocument();
    expect(screen.getByText("Büyüyor")).toBeInTheDocument();

    // Open harvest modal
    await user.click(screen.getAllByRole("button", { name: "Hasat ekle" })[0]);
    const dialog = screen.getByRole("dialog", { name: "Hasat ekle" });

    await user.type(within(dialog).getByLabelText(/Miktar \(kg\)/), "450,5");
    const dateInput = within(dialog).getByLabelText(/Hasat tarihi/);
    await user.clear(dateInput);
    await user.type(dateInput, "2026-11-20");
    await user.type(within(dialog).getByLabelText("Not"), "İkinci biçim");

    await user.click(within(dialog).getByRole("button", { name: "Hasat ekle" }));

    // Modal closes, toast appears, old & new harvests both appear, planting totals & status update
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("İkinci biçim")).toBeInTheDocument();
    expect(screen.getByText("İlk biçim")).toBeInTheDocument();
    expect(screen.getByText("1.450,5 kg")).toBeInTheDocument();
    expect(screen.getByText("Hasat edildi")).toBeInTheDocument();
    expect(screen.getByText("450,5 kg hasat kaydı eklendi.")).toBeInTheDocument();
  });
});

describe("archiving and restoring fields and crop types", () => {
  it("filters archived fields, shows Arşivlendi badge, handles 409 active planting conflict, and restores", async () => {
    const user = userEvent.setup();
    const idleField: Field = {
      ...sampleField,
      id: "field-idle",
      name: "Boş Tarla",
      activePlanting: null,
    };
    const archivedField: Field = {
      ...idleField,
      isArchived: true,
      archivedAt: "2026-12-10T08:00:00.000Z",
    };
    let isIdleArchived = false;

    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith(`/fields/${sampleField.id}/archive`) && init?.method === "POST") {
        return jsonResponse(
          {
            statusCode: 409,
            message:
              "This field has an active planting (PLANTED or GROWING); harvest or cancel it first",
          },
          409,
        );
      }
      if (url.pathname.endsWith(`/fields/${idleField.id}/archive`) && init?.method === "POST") {
        isIdleArchived = true;
        return jsonResponse(archivedField);
      }
      if (url.pathname.endsWith(`/fields/${idleField.id}/restore`) && init?.method === "POST") {
        isIdleArchived = false;
        return jsonResponse(idleField);
      }
      const archivedParam = url.searchParams.get("archived") ?? "false";
      const all = [sampleField, isIdleArchived ? archivedField : idleField];
      const filtered =
        archivedParam === "all"
          ? all
          : archivedParam === "true"
            ? all.filter((f) => f.isArchived)
            : all.filter((f) => !f.isArchived);
      return jsonResponse({ items: filtered, total: filtered.length, page: 1, limit: 10 });
    });

    renderWithToast(<FieldsView role="ADMIN" />);
    expect(await screen.findByRole("link", { name: "Kuzey Tarla" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Boş Tarla" })).toBeInTheDocument();

    // Active planting conflict shows Turkish 409 inside ConfirmDialog
    await user.click(screen.getByRole("button", { name: "Kuzey Tarla tarlasını arşivle" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Arşivle" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Bu tarlada aktif bir ekim (Ekildi veya Büyüyor) bulunuyor",
    );
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Vazgeç" }));

    // Archiving idle field succeeds and hides it from active list
    await user.click(screen.getByRole("button", { name: "Boş Tarla tarlasını arşivle" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Arşivle" }));
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Boş Tarla" })).not.toBeInTheDocument(),
    );

    // Switch filter to Arşivlenenler -> shows badge and restore button
    await user.selectOptions(screen.getByLabelText("Arşiv durumu"), "true");
    expect(await screen.findByRole("link", { name: "Boş Tarla" })).toBeInTheDocument();
    expect(screen.getAllByText("Arşivlendi").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Boş Tarla tarlasını geri yükle" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Geri yükle" }));
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Boş Tarla" })).not.toBeInTheDocument(),
    );
  });

  it("keeps history but hides harvest actions until a failed field check succeeds", async () => {
    const user = userEvent.setup();
    let unavailable = true;
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith("/harvests")) {
        return jsonResponse({ items: [sampleHarvest], total: 1, page: 1, limit: 10 });
      }
      if (path.endsWith("/plantings/planting-1")) return jsonResponse(samplePlanting);
      return unavailable ? jsonResponse({}, 500) : jsonResponse(sampleField);
    });
    renderWithToast(<PlantingDetailView id="planting-1" role="ADMIN" />);
    expect(await screen.findByText("İlk biçim")).toBeInTheDocument();
    expect(screen.queryAllByRole("button", { name: "Hasat ekle" })).toHaveLength(0);
    unavailable = false;
    await user.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect((await screen.findAllByRole("button", { name: "Hasat ekle" })).length).toBeGreaterThan(0);
  });

  it("blocks new plantings/harvests on archived fields and supports CropTypesView archiving", async () => {
    const user = userEvent.setup();
    const archivedField: Field = {
      ...sampleField,
      activePlanting: null,
      isArchived: true,
      archivedAt: "2026-12-10T08:00:00.000Z",
    };
    const archivedCrop: CropType = {
      ...sampleCropType,
      isArchived: true,
      archivedAt: "2026-12-10T08:00:00.000Z",
    };

    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith(`/crop-types/${sampleCropType.id}/archive`) && init?.method === "POST") {
        return jsonResponse(archivedCrop);
      }
      if (url.pathname.endsWith("/crop-types")) {
        const archivedParam = url.searchParams.get("archived") ?? "false";
        const items = archivedParam === "true" ? [archivedCrop] : [sampleCropType];
        return jsonResponse({ items, total: items.length, page: 1, limit: 10 });
      }
      if (url.pathname.endsWith(`/fields/${sampleField.id}`)) {
        return jsonResponse(archivedField);
      }
      if (url.pathname.endsWith("/plantings/planting-1/harvests")) {
        return jsonResponse({ items: [sampleHarvest], total: 1, page: 1, limit: 10 });
      }
      if (url.pathname.endsWith("/plantings/planting-1")) {
        return jsonResponse(samplePlanting);
      }
      if (url.pathname.endsWith("/plantings")) {
        return jsonResponse({ items: [samplePlanting], total: 1, page: 1, limit: 10 });
      }
      return jsonResponse({});
    });

    // FieldDetailView for archived field keeps history readable and blocks Yeni ekim
    const { unmount: unmountField } = renderWithToast(
      <FieldDetailView id={sampleField.id} role="ADMIN" />,
    );
    expect(
      await screen.findByText(/Bu tarla arşivlenmiştir.*yeni ekim veya hasat kaydı eklenemez/i),
    ).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Buğday" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Yeni ekim/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Geri yükle/ })).toBeInTheDocument();
    unmountField();

    // PlantingDetailView whose field is archived hides Hasat ekle
    const { unmount: unmountPlanting } = renderWithToast(
      <PlantingDetailView id="planting-1" role="ADMIN" />,
    );
    expect(
      await screen.findByText(/Bu ekimin ait olduğu tarla arşivlenmiştir/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hasat ekle/ })).not.toBeInTheDocument();
    unmountPlanting();

    // CropTypesView archive + WORKER read-only check
    const { unmount: unmountCrops } = renderWithToast(<CropTypesView role="WORKER" />);
    await screen.findByText("Buğday");
    expect(screen.queryByRole("button", { name: /arşivle/i })).not.toBeInTheDocument();
    unmountCrops();

    renderWithToast(<CropTypesView role="ADMIN" />);
    await screen.findByText("Buğday");
    await user.click(screen.getByRole("button", { name: "Buğday ürün türünü arşivle" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Arşivle" }));
    expect(await screen.findByText("Buğday ürün türü arşivlendi.")).toBeInTheDocument();
  });
});
