import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { Button } from "./button";
import { ConfirmDialog } from "./confirm-dialog";
import { DataTable, type Column } from "./data-table";
import { Input, Select } from "./form-fields";
import { Modal } from "./modal";
import { Pagination } from "./pagination";
import { ToastProvider, useToast } from "./toast";

it("blocks clicks on a loading button", async () => {
  const onClick = vi.fn();
  render(
    <Button isLoading onClick={onClick}>
      Kaydet
    </Button>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Kaydet" }));
  expect(onClick).not.toHaveBeenCalled();
});

describe("form fields", () => {
  it("links label and error to the input", () => {
    render(<Input label="Miktar" required error="Miktar girin." hint="kg" />);
    const input = screen.getByRole("textbox", { name: "Miktar" });
    expect(input).toBeInvalid();
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription("Miktar girin.");
  });

  it("offers a placeholder option with an empty value", () => {
    render(<Select label="Durum" placeholder="Tümü" options={[{ value: "TODO", label: "Yapılacak" }]} />);
    expect(screen.getByRole("combobox", { name: "Durum" })).toHaveValue("");
    expect(screen.getAllByRole("option")).toHaveLength(2);
  });
});

describe("DataTable", () => {
  const columns: Column<{ id: string; name: string }>[] = [{ header: "Ad", cell: (r) => r.name }];
  const base = { caption: "Tarlalar", columns, getRowKey: (r: { id: string }) => r.id };

  it("marks the table busy while loading", () => {
    render(<DataTable {...base} rows={undefined} isLoading />);
    expect(screen.getByRole("table", { name: /yükleniyor/ })).toHaveAttribute("aria-busy", "true");
  });

  it("shows rows, and the empty state without rows", () => {
    const { rerender } = render(<DataTable {...base} rows={[{ id: "1", name: "Yayla" }]} />);
    expect(screen.getByRole("cell", { name: "Yayla" })).toBeInTheDocument();
    rerender(<DataTable {...base} rows={[]} empty="Tarla yok" />);
    expect(screen.getByText("Tarla yok")).toBeInTheDocument();
  });

  it("shows the error with a working retry", async () => {
    const onRetry = vi.fn();
    render(<DataTable {...base} rows={undefined} error={new ApiError(403)} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Bu işlem için yetkiniz yok.");
    await userEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("Pagination", () => {
  it("shows the range and stops at the last page", async () => {
    const onPageChange = vi.fn();
    render(<Pagination page={3} limit={20} total={45} onPageChange={onPageChange} />);
    expect(screen.getByText("45 kayıttan 41–45 arası")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sonraki" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Önceki" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it("leads back to the last page from a page that no longer exists", async () => {
    const onPageChange = vi.fn();
    render(<Pagination page={5} limit={20} total={20} onPageChange={onPageChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Önceki" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });
});

describe("dialogs", () => {
  it("names the modal and closes it from the close button", async () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Yeni tarla">
        içerik
      </Modal>,
    );
    expect(screen.getByRole("dialog", { name: "Yeni tarla" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Kapat" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps the confirmation open with the reason when the request fails", async () => {
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Kayıt silinsin mi?"
        description="Geri alınamaz."
        confirmLabel="Kaydı sil"
        onConfirm={() => Promise.reject(new ApiError(409))}
        onClose={onClose}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Kaydı sil" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("çakışıyor");
    expect(screen.getByRole("button", { name: "Kaydı sil" })).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("toasts", () => {
  afterEach(() => vi.useRealTimers());

  it("removes success messages after a while but keeps errors", () => {
    vi.useFakeTimers();
    let toast!: ReturnType<typeof useToast>;
    function Capture() {
      toast = useToast();
      return null;
    }
    render(
      <ToastProvider>
        <Capture />
      </ToastProvider>,
    );
    act(() => {
      toast.success("Kaydedildi.");
      toast.error("Kaydedilemedi.");
    });
    expect(screen.getByText("Kaydedildi.")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.queryByText("Kaydedildi.")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Kaydedilemedi.");
  });
});
