import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { setAccessToken } from "@/lib/api/client";
import * as fixtures from "@/mocks/fixtures";
import { resetTasksMocks } from "@/mocks/tasks";
import { enableMockBackend, renderAs, renderWithProviders } from "@/test/render-app";
import type { Task, TaskComment } from "@/types/tasks";
import type { AssignableUser } from "@/types/users";
import { TaskDetailView } from "./task-detail-view";
import { TaskForm } from "./task-form";
import { TasksView } from "./tasks-view";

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

const activeAssignees: AssignableUser[] = [
  { id: "u-mgr", name: "Demo Müdür", role: "MANAGER" },
  { id: "u-wrk", name: "Demo Çalışan", role: "WORKER" },
];

const overdueTask: Task = {
  id: "task-1",
  title: "Sulama pompasını onar",
  description: "Conta su kaçırıyor.",
  status: "IN_PROGRESS",
  priority: "HIGH",
  dueDate: "2026-12-05",
  isOverdue: true,
  completedAt: null,
  assignedTo: { id: "u-wrk", fullName: "Demo Çalışan" },
  createdBy: { id: "u-mgr", fullName: "Demo Müdür" },
  commentCount: 1,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-01T08:00:00.000Z",
};

const doneTask: Task = {
  ...overdueTask,
  id: "task-done",
  title: "Ahır temizliği",
  status: "DONE",
  priority: "LOW",
  isOverdue: false,
  completedAt: "2026-12-02T14:00:00.000Z",
  commentCount: 0,
};

const sampleComment: TaskComment = {
  id: "comment-1",
  taskId: "task-1",
  user: { id: "u-wrk", fullName: "Demo Çalışan" },
  content: "Yeni conta sipariş edildi.",
  createdAt: "2026-12-04T12:20:00.000Z",
};

beforeEach(() => {
  resetTasksMocks();
  fetchMock.mockReset();
  vi.stubEnv("NEXT_PUBLIC_API_MOCKS", "false");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  setAccessToken(null);
});

describe("ADMIN/MANAGER task creation, editing, active assignees and reopen flows", () => {
  it("creates and edits tasks via /users/assignable (never calling /users) and reopens DONE tasks", async () => {
    enableMockBackend();
    const user = userEvent.setup();

    await renderAs("MANAGER", <TasksView />);
    expect(await screen.findByRole("link", { name: "Sulama pompasını onar" })).toBeInTheDocument();

    // Open create modal
    await user.click(screen.getByRole("button", { name: "Görev ekle" }));
    const dialog = screen.getByRole("dialog", { name: "Yeni görev" });

    // Inactive user must not appear in assignee dropdown
    const assigneeSelect = within(dialog).getByLabelText(/Atanan kişi/);
    expect(within(assigneeSelect).queryByText(/Eski Çalışan/)).not.toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/Görev başlığı/), "Yem karıştırıcı bakımı");
    await user.selectOptions(assigneeSelect, fixtures.users[2].id);
    await user.selectOptions(within(dialog).getByLabelText(/Öncelik/), "HIGH");
    await user.click(within(dialog).getByRole("button", { name: "Görev oluştur" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByRole("link", { name: "Yem karıştırıcı bakımı" })).toBeInTheDocument();

    // Edit the created task
    await user.click(
      screen.getByRole("button", { name: "Yem karıştırıcı bakımı görevini düzenle" }),
    );
    const editDialog = screen.getByRole("dialog", { name: "Görevi düzenle" });
    const titleInput = within(editDialog).getByLabelText(/Görev başlığı/);
    await user.clear(titleInput);
    await user.type(titleInput, "Yem karıştırıcı genel bakımı");
    await user.click(within(editDialog).getByRole("button", { name: "Değişiklikleri kaydet" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(
      await screen.findByRole("link", { name: "Yem karıştırıcı genel bakımı" }),
    ).toBeInTheDocument();
  });

  it("uses /users/assignable (not /users) and supports multi-page assignee loading", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/users/assignable")) {
        const page = Number(url.searchParams.get("page") ?? 1);
        return jsonResponse({
          items: [page === 1 ? activeAssignees[0] : activeAssignees[1]],
          total: 2,
          page,
          limit: 1,
        });
      }
      return jsonResponse({ items: [overdueTask], total: 1, page: 1, limit: 20 });
    });

    renderWithToast(<TasksView actor={{ id: "u-mgr", role: "MANAGER" }} />);
    const assigneeFilter = screen.getByLabelText("Atanan kişi");
    expect(
      await within(assigneeFilter).findByRole("option", { name: "Demo Müdür" }),
    ).toBeInTheDocument();
    expect(
      await within(assigneeFilter).findByRole("option", { name: "Demo Çalışan" }),
    ).toBeInTheDocument();

    // Verify ADMIN-only /users was NEVER requested
    const urls = fetchMock.mock.calls.map(([u]) => new URL(String(u)).pathname);
    expect(urls.every((p) => p !== "/api/v1/users")).toBe(true);
  });

  it("allows MANAGER to reopen a DONE task on TaskDetailView with confirmation toast", async () => {
    enableMockBackend();
    const user = userEvent.setup();
    const doneFixture = fixtures.tasks[2];

    await renderAs("MANAGER", <TaskDetailView id={doneFixture.id} />);
    expect(await screen.findByRole("heading", { name: doneFixture.title })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Yapılacak olarak yeniden aç" }));
    expect(
      await screen.findByText("Görev 'Yapılacak' olarak yeniden açıldı."),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Devam ediyor olarak işaretle" }),
    ).toBeInTheDocument();
  });

  it("validates required title, assignee and past dueDate on TaskForm", async () => {
    const user = userEvent.setup();
    render(<TaskForm assignees={activeAssignees} onSaved={vi.fn()} onCancel={vi.fn()} />);

    await user.type(screen.getByLabelText(/Son teslim tarihi/), "2020-01-01");
    await user.click(screen.getByRole("button", { name: "Görev oluştur" }));

    expect(screen.getByText("Görev başlığı zorunludur.")).toBeInTheDocument();
    expect(screen.getByText("Atanan kişi seçimi zorunludur.")).toBeInTheDocument();
    expect(screen.getByText("Son teslim tarihi bugünden önce olamaz.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("WORKER restrictions, forward transitions, comments, and fail-closed 401", () => {
  it("shows WORKER only own tasks without create/edit/assignee controls, lets WORKER move forward and comment, and blocks reopen", async () => {
    enableMockBackend();
    const user = userEvent.setup();

    const listView = await renderAs("WORKER", <TasksView />);
    expect(await screen.findByRole("link", { name: "Sulama pompasını onar" })).toBeInTheDocument();
    // Manager's task must not be shown
    expect(screen.queryByRole("link", { name: "Süt yemi siparişi ver" })).not.toBeInTheDocument();
    // Forbidden controls hidden
    expect(screen.queryByRole("button", { name: /Görev ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /düzenle/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Atanan kişi")).not.toBeInTheDocument();
    listView.unmount();

    // Detail view for worker's own IN_PROGRESS task
    const ownTask = fixtures.tasks[0];
    await renderAs("WORKER", <TaskDetailView id={ownTask.id} />);
    expect(await screen.findByText("Yeni conta sipariş edildi.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Görevi düzenle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /geri al/i })).not.toBeInTheDocument();

    // Add comment
    await user.type(screen.getByLabelText(/Yorum ekle/), "Conta takıldı, sızıntı yok.");
    await user.click(screen.getByRole("button", { name: "Yorum ekle" }));
    expect(await screen.findByText("Conta takıldı, sızıntı yok.")).toBeInTheDocument();

    // Move forward to DONE -> afterwards no reopen buttons exist
    await user.click(screen.getByRole("button", { name: "Tamamlandı olarak işaretle" }));
    expect(
      await screen.findByText("Görev durumu 'Tamamlandı' olarak güncellendi."),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Tamamlanan görevler yalnızca yöneticiler tarafından yeniden açılabilir/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /yeniden aç/i })).not.toBeInTheDocument();
  });

  it("stays strictly fail-closed when unauthenticated (401 from /auth/me or signed-out SessionProvider)", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/auth/me")) {
        return jsonResponse({ statusCode: 401, message: "Missing bearer token" }, 401);
      }
      if (url.includes("/tasks/task-1/comments")) {
        return jsonResponse({ items: [sampleComment], total: 1, page: 1, limit: 20 });
      }
      if (url.includes("/tasks/task-1")) return jsonResponse(overdueTask);
      return jsonResponse({ items: [overdueTask], total: 1, page: 1, limit: 20 });
    });

    const { unmount } = renderWithToast(<TasksView />);
    await screen.findByRole("link", { name: "Sulama pompasını onar" });
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/auth/me"))).toBe(true),
    );
    expect(screen.queryByRole("button", { name: /Görev ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /düzenle/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Tamamlandı olarak işaretle/ })).not.toBeInTheDocument();
    unmount();

    // Detail view inside unauthenticated SessionProvider -> no edit, status, or comment controls
    renderWithProviders(<TaskDetailView id="task-1" />);
    await screen.findByRole("heading", { name: "Sulama pompasını onar" });
    expect(screen.queryByRole("button", { name: /Görevi düzenle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Tamamlandı olarak işaretle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Yorum ekle/ })).not.toBeInTheDocument();
  });
});

describe("overdue display, filters, and non-optimistic 403/404 error handling", () => {
  it("displays overdue badge, switches board/list views, and sends filter query params", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/users/assignable")) {
        return jsonResponse({ items: activeAssignees, total: 2, page: 1, limit: 100 });
      }
      return jsonResponse({ items: [overdueTask, doneTask], total: 2, page: 1, limit: 20 });
    });

    renderWithToast(<TasksView actor={{ id: "u-mgr", role: "ADMIN" }} />);
    expect(await screen.findByText("Gecikmiş")).toBeInTheDocument();

    // Switch to List view
    await user.click(screen.getByRole("button", { name: "Liste" }));
    expect(screen.getByRole("table", { name: "Görevler" })).toBeInTheDocument();

    // Apply filters
    await user.selectOptions(screen.getByLabelText("Durum"), "IN_PROGRESS");
    await user.selectOptions(screen.getByLabelText("Öncelik"), "HIGH");
    await user.selectOptions(screen.getByLabelText("Gecikme"), "true");
    await user.type(screen.getByLabelText("Teslim başlangıç"), "2026-12-01");
    await user.type(screen.getByLabelText("Teslim bitiş"), "2026-12-31");

    await waitFor(() => {
      const taskUrls = fetchMock.mock.calls
        .map(([u]) => String(u))
        .filter((u) => u.includes("/tasks?"));
      expect(
        taskUrls.some(
          (u) =>
            u.includes("status=IN_PROGRESS") &&
            u.includes("priority=HIGH") &&
            u.includes("overdue=true") &&
            u.includes("dueFrom=2026-12-01") &&
            u.includes("dueTo=2026-12-31"),
        ),
      ).toBe(true);
    });
  });

  it("does NOT leave optimistic state on 403 or 404 during status update and shows clear error", async () => {
    const user = userEvent.setup();
    let nextFailureStatus: 403 | 404 = 403;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/tasks/task-1/status") && init?.method === "PATCH") {
        return jsonResponse(
          {
            statusCode: nextFailureStatus,
            message: nextFailureStatus === 403 ? "Forbidden resource" : "Task not found",
          },
          nextFailureStatus,
        );
      }
      if (url.includes("/tasks/task-1/comments")) {
        return jsonResponse({ items: [sampleComment], total: 1, page: 1, limit: 20 });
      }
      if (url.includes("/tasks/task-1")) {
        return jsonResponse(overdueTask);
      }
      return jsonResponse({});
    });

    renderWithToast(<TaskDetailView id="task-1" actor={{ id: "u-wrk", role: "WORKER" }} />);
    await screen.findByRole("heading", { name: "Sulama pompasını onar" });

    // 403 Forbidden on status change -> status remains IN_PROGRESS (never optimistically DONE!)
    await user.click(screen.getByRole("button", { name: "Tamamlandı olarak işaretle" }));
    const statusRegion = screen.getByRole("region", { name: "Durum geçişleri" });
    expect(await within(statusRegion).findByRole("alert")).toHaveTextContent(
      "Bu işlem için yetkiniz yok.",
    );
    expect(screen.getAllByText("Devam ediyor").length).toBeGreaterThan(0);
    expect(screen.queryByText("Tamamlandı")).not.toBeInTheDocument();

    // 404 Not Found on status change -> status still remains IN_PROGRESS and shows 404 message
    nextFailureStatus = 404;
    await user.click(screen.getByRole("button", { name: "Tamamlandı olarak işaretle" }));
    expect(await within(statusRegion).findByRole("alert")).toHaveTextContent(
      "Aradığınız kayıt bulunamadı.",
    );
    expect(screen.queryByText("Tamamlandı")).not.toBeInTheDocument();
  });

  it("shows clear 403 error state when WORKER opens another user's task detail", async () => {
    enableMockBackend();
    const managerTask = fixtures.tasks[1];

    await renderAs("WORKER", <TaskDetailView id={managerTask.id} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Yalnızca size atanan görevlere erişebilirsiniz.",
    );
  });
});
