import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useApiQuery } from "./use-api-query";

const fetchMock = vi.fn<typeof fetch>();
const ok = (body: unknown) => new Response(JSON.stringify(body));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

it("loads, keeps the old page while the next one loads, then replaces it", async () => {
  fetchMock.mockResolvedValueOnce(ok("page 1")).mockResolvedValueOnce(ok("page 2"));
  const { result, rerender } = renderHook(({ page }) => useApiQuery<string>("/fields", { page }), {
    initialProps: { page: 1 },
  });
  expect(result.current).toMatchObject({ data: undefined, isLoading: true });
  await waitFor(() => expect(result.current).toMatchObject({ data: "page 1", isLoading: false }));

  rerender({ page: 2 });
  expect(result.current).toMatchObject({ data: "page 1", isLoading: true });
  await waitFor(() => expect(result.current).toMatchObject({ data: "page 2", isLoading: false }));
});

it("never shows one record's data under another record's path", async () => {
  fetchMock.mockResolvedValueOnce(ok("first")).mockReturnValueOnce(new Promise(() => {}));
  const { result, rerender } = renderHook(({ path }) => useApiQuery<string>(path), {
    initialProps: { path: "/fields/1" },
  });
  await waitFor(() => expect(result.current.data).toBe("first"));
  rerender({ path: "/fields/2" });
  expect(result.current).toMatchObject({ data: undefined, isLoading: true });
});

it("ignores a slow response for an old filter", async () => {
  const slow = Promise.withResolvers<Response>();
  fetchMock
    .mockReturnValueOnce(slow.promise)
    .mockResolvedValueOnce(ok("new"));
  const { result, rerender } = renderHook(
    ({ search }) => useApiQuery<string>("/fields", { search }),
    { initialProps: { search: "a" } },
  );
  rerender({ search: "ab" });
  await waitFor(() => expect(result.current.data).toBe("new"));
  await act(async () => slow.resolve(ok("old")));
  expect(result.current.data).toBe("new");
});

it("exposes the error and recovers on refetch", async () => {
  fetchMock
    .mockResolvedValueOnce(new Response("{}", { status: 403 }))
    .mockResolvedValueOnce(ok("fine"));
  const { result } = renderHook(() => useApiQuery<string>("/reports/summary"));
  await waitFor(() => expect(result.current.error?.status).toBe(403));
  act(() => result.current.refetch());
  expect(result.current).toMatchObject({ error: undefined, isLoading: true });
  await waitFor(() => expect(result.current.data).toBe("fine"));
});

it("does not request anything for a null path", () => {
  const { result } = renderHook(() => useApiQuery(null));
  expect(result.current.isLoading).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
});
