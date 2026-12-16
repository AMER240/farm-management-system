import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { enableMockBackend, renderAs } from "@/test/render-app";
import { UsersView } from "./users-view";

// The mock backend keeps its data between the tests of this file.
beforeEach(enableMockBackend);

const dialog = () => within(screen.getByRole("dialog"));
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));

it("creates a user and shows it in the list", async () => {
  await renderAs("ADMIN", <UsersView />);
  await click("Kullanıcı ekle");
  await userEvent.type(dialog().getByLabelText(/Ad soyad/), "Ayşe Örnek");
  await userEvent.type(dialog().getByLabelText(/E-posta/), " Ayse@Farm.local ");
  await userEvent.selectOptions(dialog().getByLabelText(/Rol/), "Çalışan");
  await userEvent.type(dialog().getByLabelText(/Şifre/), "demo-password");
  await userEvent.click(dialog().getByRole("button", { name: "Kullanıcı ekle" }));

  expect(await screen.findByRole("cell", { name: "ayse@farm.local" })).toBeInTheDocument();
  expect(screen.getByText("Ayşe Örnek eklendi.")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("validates the form and shows a duplicate email from the server", async () => {
  await renderAs("ADMIN", <UsersView />);
  await click("Kullanıcı ekle");
  const submit = () => userEvent.click(dialog().getByRole("button", { name: "Kullanıcı ekle" }));
  await submit();
  for (const label of [/Ad soyad/, /E-posta/, /Rol/, /Şifre/]) {
    expect(dialog().getByLabelText(label)).toBeInvalid();
  }
  await userEvent.type(dialog().getByLabelText(/Ad soyad/), "Kopya");
  await userEvent.type(dialog().getByLabelText(/E-posta/), "worker@farm.local");
  await userEvent.selectOptions(dialog().getByLabelText(/Rol/), "Çalışan");
  await userEvent.type(dialog().getByLabelText(/Şifre/), "kisa");
  await submit();
  expect(dialog().getByLabelText(/Şifre/)).toHaveAccessibleDescription(/en az 8 karakter/i);

  await userEvent.clear(dialog().getByLabelText(/Şifre/));
  await userEvent.type(dialog().getByLabelText(/Şifre/), "demo-password");
  await submit();
  expect(await dialog().findByRole("alert")).toHaveTextContent("başka bir kullanıcıda kayıtlı");
});

it("sends only the changed fields when editing", async () => {
  await renderAs("ADMIN", <UsersView />);
  const patch = vi.spyOn(api, "patch");
  await userEvent.click(await screen.findByRole("button", { name: "Düzenle: Demo Çalışan" }));
  const name = dialog().getByLabelText(/Ad soyad/);
  await userEvent.clear(name);
  await userEvent.type(name, "Yeni Ad");
  await userEvent.click(dialog().getByRole("button", { name: "Değişiklikleri kaydet" }));
  expect(await screen.findByRole("cell", { name: "Yeni Ad" })).toBeInTheDocument();
  expect(patch).toHaveBeenCalledWith(expect.any(String), { name: "Yeni Ad" });
});

it("deactivates after confirmation, but never offers it for your own account", async () => {
  await renderAs("ADMIN", <UsersView />);
  await userEvent.click(await screen.findByRole("button", { name: "Pasifleştir: Demo Müdür" }));
  await userEvent.click(dialog().getByRole("button", { name: "Pasifleştir" }));
  expect(
    await screen.findByRole("button", { name: "Etkinleştir: Demo Müdür" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Pasifleştir: Demo Yönetici" }),
  ).not.toBeInTheDocument();
});

it("keeps the last administrator and updates the session after editing yourself", async () => {
  const { getSession } = await renderAs("ADMIN", <UsersView />);
  await userEvent.click(await screen.findByRole("button", { name: "Düzenle: Demo Yönetici" }));
  await userEvent.selectOptions(dialog().getByLabelText(/Rol/), "Çalışan");
  const save = () => dialog().getByRole("button", { name: "Değişiklikleri kaydet" });
  await userEvent.click(save());
  expect(await dialog().findByRole("alert")).toHaveTextContent("en az bir aktif yönetici");

  await userEvent.selectOptions(dialog().getByLabelText(/Rol/), "Yönetici");
  await userEvent.type(dialog().getByLabelText(/Ad soyad/), " II");
  await userEvent.click(save());
  await waitFor(() => expect(getSession().user?.name).toBe("Demo Yönetici II"));
});
