import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { addDays } from "@/lib/dates";
import { todayUtc } from "@/lib/format";
import { animals } from "@/mocks/fixtures";
import { enableMockBackend, renderAs } from "@/test/render-app";
import { AnimalView } from "./animal-view";
import { AnimalsView } from "./animals-view";

// The mock backend keeps its data between the tests of this file.
beforeEach(enableMockBackend);

const idOf = (tagNumber: string) => animals.find((a) => a.tagNumber === tagNumber)!.id;
const COW = "TR-0001";
const CHICKEN = "TR-0103";
const SOLD_GOAT = "TR-0210";

const dialog = () => within(screen.getByRole("dialog"));
const click = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const openTab = async (name: string) =>
  userEvent.click(await screen.findByRole("tab", { name }));

async function fill(label: string | RegExp, value: string) {
  const input = dialog().getByLabelText(label);
  await userEvent.clear(input);
  await userEvent.type(input, value);
}

describe("animal list", () => {
  it("filters by type and can clear filters that match nothing", async () => {
    await renderAs("WORKER", <AnimalsView />);
    expect(await screen.findByRole("link", { name: COW })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Tür"), "Keçi");
    await waitFor(() => expect(screen.queryByRole("link", { name: COW })).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: SOLD_GOAT })).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Durum"), "Hasta");
    await userEvent.click(await screen.findByRole("button", { name: "Filtreleri temizle" }));
    expect(await screen.findByRole("link", { name: COW })).toBeInTheDocument();
  });

  it("is read-only for workers", async () => {
    await renderAs("WORKER", <AnimalsView />);
    await screen.findByRole("link", { name: COW });
    expect(screen.queryByRole("button", { name: "Hayvan ekle" })).not.toBeInTheDocument();
  });

  it("adds an animal, refusing a future birth date and a used tag", async () => {
    await renderAs("MANAGER", <AnimalsView />);
    await click("Hayvan ekle");
    const save = () => userEvent.click(dialog().getByRole("button", { name: "Hayvan ekle" }));
    await fill(/Küpe numarası/, COW.toLowerCase()); // Tags clash regardless of case.
    await userEvent.selectOptions(dialog().getByLabelText(/Tür/), "Koyun");
    await userEvent.selectOptions(dialog().getByLabelText(/Cinsiyet/), "Dişi");
    await fill(/Doğum tarihi/, addDays(todayUtc(), 1));
    await save();
    expect(dialog().getByLabelText(/Doğum tarihi/)).toBeInvalid();

    await fill(/Doğum tarihi/, "2025-03-01");
    await save();
    expect(await dialog().findByRole("alert")).toHaveTextContent("çakışıyor");

    await fill(/Küpe numarası/, "TR-0900");
    await save();
    expect(await screen.findByRole("link", { name: "TR-0900" })).toBeInTheDocument();
  });
});

describe("animal details", () => {
  it("explains a missing animal", async () => {
    await renderAs("ADMIN", <AnimalView id="nope" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("bulunamadı");
  });

  it("adds, edits, archives and restores a health record", async () => {
    await renderAs("MANAGER", <AnimalView id={idOf(COW)} />);
    await openTab("Sağlık");
    expect(await screen.findByText("Henüz sağlık kaydı yok")).toBeInTheDocument();

    await click("Sağlık kaydı ekle");
    await userEvent.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(dialog().getByLabelText(/Teşhis/)).toBeInvalid();
    await fill(/Teşhis/, "Topallık");
    await userEvent.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByRole("cell", { name: "Topallık" })).toBeInTheDocument();

    await click(/^Düzenle: Topallık/);
    await fill(/Tedavi/, "Dinlenme");
    await userEvent.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByRole("cell", { name: "Dinlenme" })).toBeInTheDocument();

    // Health records are archived, never deleted (BE-10).
    expect(screen.queryByRole("button", { name: /^Sil:/ })).not.toBeInTheDocument();
    await click(/^Arşivle: Topallık/);
    await userEvent.click(dialog().getByRole("button", { name: "Kaydı arşivle" }));
    expect(await screen.findByText("Henüz sağlık kaydı yok")).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Arşiv durumu"), "Arşivlenenler");
    expect(await screen.findByText("Arşivlendi")).toBeInTheDocument();
    await click(/^Geri yükle: Topallık/);
    await userEvent.click(dialog().getByRole("button", { name: "Kaydı geri yükle" }));
    expect(await screen.findByText("Arşivlenmiş sağlık kaydı yok")).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Arşiv durumu"), "Aktif");
    expect(await screen.findByRole("cell", { name: /Topallık/ })).toBeInTheDocument();
  });

  it("lets workers see archived health records but not change them", async () => {
    await renderAs("WORKER", <AnimalView id={idOf("TR-0002")} />);
    await openTab("Sağlık");
    expect(await screen.findByText("Mastitis")).toBeInTheDocument();
    expect(screen.queryByText("Yanlış girilen kayıt")).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Arşiv durumu"), "Tümü");
    expect(await screen.findByText("Yanlış girilen kayıt")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Arşivle|Geri yükle/ })).not.toBeInTheDocument();
  });

  it("records milk in litres as a decimal string", async () => {
    await renderAs("MANAGER", <AnimalView id={idOf(COW)} />);
    const post = vi.spyOn(api, "post");
    await openTab("Üretim");
    await click("Üretim kaydı ekle");
    await fill("Süt miktarı (litre) *", "22,75");
    await userEvent.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByRole("cell", { name: "22,75 litre" })).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(
      expect.stringContaining("/production-records"),
      expect.objectContaining({ productType: "MILK", unit: "LITER", quantity: "22.75" }),
    );
  });

  it("takes whole eggs only", async () => {
    await renderAs("MANAGER", <AnimalView id={idOf(CHICKEN)} />);
    await openTab("Üretim");
    await click("Üretim kaydı ekle");
    await fill(/Yumurta miktarı/, "2,5");
    await userEvent.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(dialog().getByLabelText(/Yumurta miktarı/)).toHaveAccessibleDescription(
      "Yumurta adedi tam sayı olmalı.",
    );
  });

  it("keeps a sold animal read-only and says why", async () => {
    await renderAs("MANAGER", <AnimalView id={idOf(SOLD_GOAT)} />);
    expect(await screen.findByText(/“Satıldı” olarak arşivlendi/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Düzenle" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Durumu değiştir" })).not.toBeInTheDocument();

    await openTab("Sağlık");
    expect(screen.getByRole("button", { name: "Sağlık kaydı ekle" })).toBeDisabled();
    expect(screen.getByText(/“Satıldı” olan hayvana sağlık kaydı/)).toBeInTheDocument();

    await openTab("Üretim");
    expect(screen.getByRole("button", { name: "Üretim kaydı ekle" })).toBeDisabled();
    expect(screen.getByText(/“Satıldı” olan hayvana üretim kaydı/)).toBeInTheDocument();
  });

  it("refuses a record dated before the animal was born", async () => {
    await renderAs("MANAGER", <AnimalView id={idOf(CHICKEN)} />);
    await openTab("Sağlık");
    await click("Sağlık kaydı ekle");
    await fill(/Teşhis/, "Kontrol");
    await fill(/Tarih/, "2026-01-01");
    await userEvent.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(dialog().getByLabelText(/Tarih/)).toHaveAccessibleDescription(
      "Tarih hayvanın doğum tarihinden önce olamaz.",
    );
  });

  it("offers only the status changes the backend allows", async () => {
    await renderAs("ADMIN", <AnimalView id={idOf("TR-0002")} />);
    await userEvent.click(await screen.findByRole("button", { name: "Durumu değiştir" }));
    const options = within(dialog().getByLabelText(/Yeni durum/))
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual(["Seçin", "Aktif", "Satıldı", "Öldü"]);
  });

  it("changes the status in its own dialog", async () => {
    await renderAs("ADMIN", <AnimalView id={idOf(CHICKEN)} />);
    await userEvent.click(await screen.findByRole("button", { name: "Durumu değiştir" }));
    await userEvent.selectOptions(dialog().getByLabelText(/Yeni durum/), "Hasta");
    await userEvent.click(dialog().getByRole("button", { name: "Durumu değiştir" }));
    expect(await screen.findByText("Durum “Hasta” olarak değiştirildi.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Hasta")).toBeInTheDocument());
  });

  it("offers workers no changes", async () => {
    await renderAs("WORKER", <AnimalView id={idOf(COW)} />);
    await openTab("Üretim");
    expect(await screen.findByRole("cell", { name: "19,5 litre" })).toBeInTheDocument();
    for (const name of [/Düzenle/, /Sil/, /ekle/, /Durumu değiştir/]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });

  it("moves between tabs with the arrow keys", async () => {
    await renderAs("WORKER", <AnimalView id={idOf(COW)} />);
    await openTab("Genel");
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Üretim" })).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: "Üretim" })).toBeInTheDocument();
  });
});
