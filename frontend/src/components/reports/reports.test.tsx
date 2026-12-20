import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { todayUtc } from "@/lib/format";
import { lastDays } from "@/lib/report-range";
import type { SummaryReport, TaskReport } from "@/types/reports";
import { DailyBarChart } from "./daily-bar-chart";
import { DashboardView } from "./dashboard-view";
import { ReportsView } from "./reports-view";
import { completionRate, TaskReportSection } from "./task-report";

// Example from docs/api/reports.md.
const summary: SummaryReport = {
  range: { from: "2026-11-07", to: "2026-12-06", days: 30 },
  animals: {
    total: 24,
    byType: [
      { type: "COW", count: 4 },
      { type: "CHICKEN", count: 20 },
    ],
    byStatus: [{ status: "ACTIVE", count: 24 }],
  },
  fields: { total: 3, active: 2 },
  plantings: {
    active: 2,
    byStatus: [
      { status: "PLANTED", count: 1 },
      { status: "GROWING", count: 1 },
      { status: "HARVESTED", count: 4 },
      { status: "CANCELLED", count: 0 },
    ],
  },
  production: {
    totals: [
      { product: "EGG", unit: "PIECE", quantity: "30" },
      { product: "MILK", unit: "LITER", quantity: "120.5" },
    ],
  },
  harvest: { totalKg: "1500.25", count: 2 },
  inventory: {
    lowStockCount: 1,
    lowStockItems: [
      { id: "1", name: "Süt yemi", unit: "KG", currentQuantity: "5", minQuantity: "10" },
    ],
  },
  tasks: { total: 5, byStatus: { TODO: 2, IN_PROGRESS: 0, DONE: 3 }, overdue: 1 },
};

const emptySummary: SummaryReport = {
  range: summary.range,
  animals: { total: 0, byType: [], byStatus: [] },
  fields: { total: 0, active: 0 },
  plantings: { active: 0, byStatus: [] },
  production: { totals: [] },
  harvest: { totalKg: "0", count: 0 },
  inventory: { lowStockCount: 0, lowStockItems: [] },
  tasks: { total: 0, byStatus: { TODO: 0, IN_PROGRESS: 0, DONE: 0 }, overdue: 0 },
};

describe("dashboard", () => {
  it("shows the documented sample, with each unit on its own card", async () => {
    vi.spyOn(api, "get").mockResolvedValue(summary);
    render(<DashboardView />);
    expect(await screen.findByRole("link", { name: /^Hayvan 24/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Geciken görev 1/ })).toBeInTheDocument();
    expect(screen.getByText("1.500,25")).toHaveTextContent("1.500,25 kg");
    expect(screen.getByText("Yumurta üretimi").parentElement).toHaveTextContent("30 adet");
    expect(screen.getByText("Süt üretimi").parentElement).toHaveTextContent("120,5 litre");
    expect(screen.getByRole("cell", { name: "Süt yemi" })).toBeInTheDocument();
  });

  it("separates current counts from period totals", async () => {
    vi.spyOn(api, "get").mockResolvedValue(summary);
    render(<DashboardView />);
    expect(await screen.findByRole("heading", { name: "Şu anki durum" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Son 30 günün toplamı" })).toBeInTheDocument();
    expect(screen.getByText("07.11.2026 – 06.12.2026")).toBeInTheDocument();
  });

  it("shows an empty farm without warnings", async () => {
    vi.spyOn(api, "get").mockResolvedValue(emptySummary);
    render(<DashboardView />);
    expect(await screen.findByText("Stoğu azalan ürün yok")).toBeInTheDocument();
    expect(screen.queryByText("Gecikmiş")).not.toBeInTheDocument();
    expect(screen.queryByText("Stok düşük")).not.toBeInTheDocument();
  });

  it("explains a forbidden role", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new ApiError(403));
    render(<DashboardView />);
    expect(await screen.findByRole("alert")).toHaveTextContent("yetkiniz yok");
  });
});

describe("reports", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_API_MOCKS", "true"));
  const findCharts = () => screen.findAllByRole("group", { name: /grafik/ });

  it("starts with the last 30 days and draws one chart per product", async () => {
    const get = vi.spyOn(api, "get");
    render(<ReportsView />);
    await waitFor(async () => expect(await findCharts()).toHaveLength(3));
    const { from, to } = lastDays(30, todayUtc());
    expect(get).toHaveBeenCalledWith(`/reports/harvest?from=${from}&to=${to}`, expect.anything());
    expect(screen.getByRole("button", { name: "Son 30 gün" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("does not request an invalid range, and recovers once it is valid", async () => {
    render(<ReportsView />);
    await findCharts();
    const get = vi.spyOn(api, "get");
    fireEvent.change(screen.getByLabelText("Başlangıç"), { target: { value: "2020-01-01" } });
    expect(screen.getByRole("alert")).toHaveTextContent("366");
    expect(get).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Son 7 gün" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("says so when a period has no data", async () => {
    const range = { from: "2026-12-01", to: "2026-12-01", days: 1 };
    vi.spyOn(api, "get").mockImplementation((path) =>
      Promise.resolve(
        path.startsWith("/reports/harvest")
          ? { range, unit: "KG", total: "0", points: [{ date: "2026-12-01", quantity: "0" }] }
          : path.startsWith("/reports/tasks")
            ? { asOf: "2026-12-01", employees: [], totals: taskReport.totals }
            : { range, series: [] },
      ) as never,
    );
    render(<ReportsView />);
    expect(await screen.findByText("Bu dönemde kayıt yok.")).toBeInTheDocument();
    expect(await screen.findByText("Bu dönemde üretim kaydı yok")).toBeInTheDocument();
  });
});

describe("daily chart", () => {
  const points = [
    { date: "2026-12-01", quantity: "0" },
    { date: "2026-12-02", quantity: "1250.5" },
  ];

  it("reads out values with the keyboard", async () => {
    render(<DailyBarChart label="Hasat" unit="kg" points={points} />);
    act(() => screen.getByRole("group", { name: /Hasat/ }).focus());
    expect(screen.getByText("02.12.2026: 1.250,5 kg")).toBeInTheDocument();
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByText("01.12.2026: 0 kg")).toBeInTheDocument();
  });

  it("offers the same numbers as a table", () => {
    render(<DailyBarChart label="Hasat" unit="kg" points={points} />);
    const table = screen.getByRole("table", { name: "Hasat", hidden: true });
    expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(3);
    expect(table).toHaveTextContent("1.250,5");
  });
});

// Example from docs/api/reports.md, plus an inactive user who still has a task.
const taskReport: TaskReport = {
  asOf: "2026-12-14",
  employees: [
    { id: "w", name: "Ali Worker", email: "worker@farm.local", role: "WORKER", active: true,
      totalAssigned: 6, completed: 2, open: 4, overdue: 2 },
    { id: "m", name: "Mia Manager", email: "manager@farm.local", role: "MANAGER", active: true,
      totalAssigned: 0, completed: 0, open: 0, overdue: 0 },
    { id: "o", name: "Old Worker", email: "old@farm.local", role: "WORKER", active: false,
      totalAssigned: 1, completed: 1, open: 0, overdue: 0 },
  ],
  totals: { totalAssigned: 7, completed: 3, open: 4, overdue: 2 },
};

describe("employee task report", () => {
  const rowOf = (name: string) => screen.getByRole("cell", { name: new RegExp(name) }).closest("tr")!;

  it("shows each employee's counts, overdue tasks and the totals", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue(taskReport);
    render(<TaskReportSection />);
    expect(await screen.findByText(/14\.12\.2026 itibarıyla/)).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/reports/tasks", expect.anything());

    const ali = within(rowOf("Ali Worker"));
    expect(ali.getByText("Çalışan")).toBeInTheDocument();
    expect(ali.getByText("%33")).toBeInTheDocument();
    expect(ali.getAllByText("2")).toHaveLength(2); // completed and overdue (badge)
    expect(within(rowOf("Mia Manager")).getByText("—")).toBeInTheDocument();
    expect(within(rowOf("Old Worker")).getByText("Pasif kullanıcı")).toBeInTheDocument();

    const totals = screen.getByText("Atanan görev").parentElement!;
    expect(totals).toHaveTextContent("7");
  });

  it("explains a forbidden role", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new ApiError(403));
    render(<TaskReportSection />);
    expect(await screen.findByRole("alert")).toHaveTextContent("yetkiniz yok");
  });

  it("handles a farm without users", async () => {
    vi.spyOn(api, "get").mockResolvedValue({
      asOf: "2026-12-14",
      employees: [],
      totals: { totalAssigned: 0, completed: 0, open: 0, overdue: 0 },
    });
    render(<TaskReportSection />);
    expect(await screen.findByText("Gösterilecek çalışan yok")).toBeInTheDocument();
    expect(screen.queryByText("Atanan görev")).not.toBeInTheDocument();
  });

  it("is part of the reports page and works with the mock backend", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_MOCKS", "true");
    render(<ReportsView />);
    expect(await screen.findByRole("heading", { name: "Çalışan görevleri" })).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: "Çalışanlara göre görev durumu" })).toBeInTheDocument();
  });

  it("rounds the completion rate and has none without tasks", () => {
    expect(completionRate({ totalAssigned: 3, completed: 2, open: 1, overdue: 0 })).toBe(67);
    expect(completionRate({ totalAssigned: 0, completed: 0, open: 0, overdue: 0 })).toBeNull();
  });
});
