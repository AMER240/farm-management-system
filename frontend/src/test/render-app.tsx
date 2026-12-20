import { act, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { setAccessToken } from "@/lib/api/client";
import { SessionProvider, useSession } from "@/lib/auth/session";
import type { Role } from "@/types/users";

/** Answers API calls from src/mocks. `unstubEnvs` in the Vitest config undoes it after each test. */
export function enableMockBackend() {
  vi.stubEnv("NEXT_PUBLIC_API_MOCKS", "true");
  setAccessToken(null);
}

/** Renders with the providers of the root layout. */
export function renderWithProviders(ui: ReactNode) {
  return render(
    <SessionProvider>
      <ToastProvider>{ui}</ToastProvider>
    </SessionProvider>,
  );
}

/** Renders once the demo user of the given role is signed in. */
export async function renderAs(role: Role, ui: ReactNode) {
  const email = `${role.toLowerCase()}@farm.local`;
  let session!: ReturnType<typeof useSession>;
  function AfterLogin() {
    session = useSession();
    return session.user ? ui : null;
  }
  const result = renderWithProviders(<AfterLogin />);
  await act(async () => {
    await session.login({ email, password: "demo" });
  });
  return { ...result, getSession: () => session };
}
