import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAccessToken } from "@/lib/api/client";
import { SessionProvider, useSession } from "@/lib/auth/session";
import { useCanManage } from "./use-can-manage";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubEnv("NEXT_PUBLIC_API_MOCKS", "false");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  setAccessToken(null);
});

describe("useCanManage (fail-closed)", () => {
  it("returns false on 401 and server errors when outside SessionProvider", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ statusCode: 401, message: "Missing bearer token" }, 401),
    );
    const { result, unmount } = renderHook(() => useCanManage());
    expect(result.current).toBe(false);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(result.current).toBe(false);
    unmount();

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ statusCode: 500, message: "Internal Server Error" }, 500),
    );
    const { result: errResult } = renderHook(() => useCanManage());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(errResult.current).toBe(false);
  });

  it("returns false when signed out inside SessionProvider and respects ADMIN/MANAGER/WORKER after login", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_MOCKS", "true");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <SessionProvider>{children}</SessionProvider>
    );

    const { result } = renderHook(
      () => ({ canManage: useCanManage(), session: useSession() }),
      { wrapper },
    );

    // Unauthenticated session is strictly fail-closed
    expect(result.current.canManage).toBe(false);

    await act(async () => {
      await result.current.session.login({ email: "admin@farm.local", password: "demo" });
    });
    expect(result.current.canManage).toBe(true);

    await act(async () => {
      await result.current.session.login({ email: "manager@farm.local", password: "demo" });
    });
    expect(result.current.canManage).toBe(true);

    await act(async () => {
      await result.current.session.login({ email: "worker@farm.local", password: "demo" });
    });
    expect(result.current.canManage).toBe(false);

    act(() => {
      result.current.session.logout();
    });
    expect(result.current.canManage).toBe(false);
  });
});
