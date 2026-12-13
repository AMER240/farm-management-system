import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { api, setAccessToken } from "@/lib/api/client";
import { enableMockBackend, renderAs, renderWithProviders } from "@/test/render-app";
import { AuthGate } from "./auth-gate";

const nav = vi.hoisted(() => ({ pathname: "/fields", replace: vi.fn() }));
const router = vi.hoisted(() => ({ replace: nav.replace }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname, useRouter: () => router }));

const page = (
  <AuthGate>
    <p>gizli içerik</p>
  </AuthGate>
);

beforeEach(() => {
  enableMockBackend();
  nav.replace.mockReset();
  nav.pathname = "/fields";
});

it("sends visitors to the login page without showing the content", () => {
  renderWithProviders(page);
  expect(nav.replace).toHaveBeenCalledWith("/login");
  expect(screen.queryByText("gizli içerik")).not.toBeInTheDocument();
});

it("shows the page, the user and a menu for their role", async () => {
  await renderAs("WORKER", page);
  expect(screen.getByText("gizli içerik")).toBeInTheDocument();
  expect(screen.getByText("Demo Çalışan")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Kullanıcılar" })).not.toBeInTheDocument();
});

it("refuses a page the role may not open", async () => {
  nav.pathname = "/users";
  await renderAs("MANAGER", page);
  expect(screen.getByRole("alert")).toHaveTextContent("Bu işlem için yetkiniz yok.");
  expect(screen.queryByText("gizli içerik")).not.toBeInTheDocument();
});

it.each(["/dashboard", "/reports"])("sends a worker from %s to their tasks", async (pathname) => {
  nav.pathname = pathname;
  await renderAs("WORKER", page);
  expect(nav.replace).toHaveBeenCalledWith("/tasks");
  expect(screen.queryByText("gizli içerik")).not.toBeInTheDocument();
});

it("forgets the token on logout", async () => {
  const { getSession } = await renderAs("ADMIN", page);
  await userEvent.click(screen.getByRole("button", { name: "Çıkış yap" }));
  expect(getSession()).toMatchObject({ user: null, isExpired: false });
  await expect(api.get("/auth/me")).rejects.toMatchObject({ status: 401 });
});

it("ends the session when the server rejects the token", async () => {
  const { getSession } = await renderAs("ADMIN", page);
  setAccessToken("mock-token:unknown");
  await act(() => api.get("/fields").catch(() => {}));
  await waitFor(() => expect(getSession()).toMatchObject({ user: null, isExpired: true }));
});
