import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { enableMockBackend, renderWithProviders } from "@/test/render-app";
import { LoginForm } from "./login-form";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  enableMockBackend();
  router.replace.mockReset();
});

async function submit(email: string, password: string) {
  if (email) await userEvent.type(screen.getByLabelText(/E-posta/), email);
  if (password) await userEvent.type(screen.getByLabelText(/Şifre/), password);
  await userEvent.click(screen.getByRole("button", { name: "Giriş yap" }));
}

it.each([
  ["admin@farm.local", "/dashboard"],
  ["worker@farm.local", "/tasks"],
])("takes %s to %s", async (email, path) => {
  renderWithProviders(<LoginForm />);
  await submit(email, "demo");
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(path));
});

it("explains a wrong password, clears it and keeps the email", async () => {
  renderWithProviders(<LoginForm />);
  await submit("admin@farm.local", "wrong");
  expect(await screen.findByRole("alert")).toHaveTextContent("E-posta veya şifre hatalı");
  expect(screen.getByLabelText(/Şifre/)).toHaveValue("");
  expect(screen.getByLabelText(/E-posta/)).toHaveValue("admin@farm.local");
  expect(router.replace).not.toHaveBeenCalled();
});

it("refuses a deactivated account", async () => {
  renderWithProviders(<LoginForm />);
  await submit("former@farm.local", "demo");
  expect(await screen.findByRole("alert")).toHaveTextContent("hesabınız pasif");
});

it("asks for missing fields without a request", async () => {
  renderWithProviders(<LoginForm />);
  await submit("", "");
  expect(screen.getByLabelText(/E-posta/)).toHaveAccessibleDescription("E-posta adresinizi girin.");
  expect(screen.getByLabelText(/Şifre/)).toHaveAccessibleDescription("Şifrenizi girin.");
});
