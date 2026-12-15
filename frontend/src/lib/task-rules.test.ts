import { describe, expect, it } from "vitest";
import {
  allowedTaskStatusTransitions,
  canAccessTask,
  computeIsOverdue,
  isReopenTransition,
  transitionActionLabel,
  validateTaskDueDateOnCreate,
} from "./task-rules";

describe("task transition strategy", () => {
  it("allows WORKER forward transitions only (no reopen)", () => {
    expect(allowedTaskStatusTransitions("WORKER", "TODO")).toEqual(["IN_PROGRESS"]);
    expect(allowedTaskStatusTransitions("WORKER", "IN_PROGRESS")).toEqual(["DONE"]);
    expect(allowedTaskStatusTransitions("WORKER", "DONE")).toEqual([]);
  });

  it("allows ADMIN and MANAGER forward and reopen transitions", () => {
    for (const role of ["ADMIN", "MANAGER"] as const) {
      expect(allowedTaskStatusTransitions(role, "TODO")).toEqual(["IN_PROGRESS"]);
      expect(allowedTaskStatusTransitions(role, "IN_PROGRESS")).toEqual(["DONE", "TODO"]);
      expect(allowedTaskStatusTransitions(role, "DONE")).toEqual(["TODO", "IN_PROGRESS"]);
    }
    expect(isReopenTransition("DONE", "TODO")).toBe(true);
    expect(isReopenTransition("DONE", "IN_PROGRESS")).toBe(true);
    expect(isReopenTransition("IN_PROGRESS", "TODO")).toBe(true);
    expect(isReopenTransition("TODO", "IN_PROGRESS")).toBe(false);
    expect(transitionActionLabel("DONE", "TODO")).toContain("yeniden aç");
  });
});

describe("task access, overdue, and due date rules", () => {
  const task = { assignedTo: { id: "worker-1", fullName: "Çalışan" } };

  it("enforces fail-closed access rules", () => {
    expect(canAccessTask(task, null)).toBe(false);
    expect(canAccessTask(task, { id: "admin-1", role: "ADMIN" })).toBe(true);
    expect(canAccessTask(task, { id: "mgr-1", role: "MANAGER" })).toBe(true);
    expect(canAccessTask(task, { id: "worker-1", role: "WORKER" })).toBe(true);
    expect(canAccessTask(task, { id: "worker-2", role: "WORKER" })).toBe(false);
  });

  it("computes overdue only for non-DONE tasks before todayUtc", () => {
    expect(computeIsOverdue({ dueDate: "2026-12-10", status: "TODO" }, "2026-12-14")).toBe(true);
    expect(computeIsOverdue({ dueDate: "2026-12-10", status: "IN_PROGRESS" }, "2026-12-14")).toBe(true);
    expect(computeIsOverdue({ dueDate: "2026-12-10", status: "DONE" }, "2026-12-14")).toBe(false);
    expect(computeIsOverdue({ dueDate: "2026-12-14", status: "TODO" }, "2026-12-14")).toBe(false);
    expect(computeIsOverdue({ dueDate: null, status: "TODO" }, "2026-12-14")).toBe(false);
  });

  it("rejects past dueDate on create", () => {
    expect(validateTaskDueDateOnCreate("2026-12-13", "2026-12-14")).toBe(
      "Son teslim tarihi bugünden önce olamaz.",
    );
    expect(validateTaskDueDateOnCreate("2026-12-14", "2026-12-14")).toBeUndefined();
    expect(validateTaskDueDateOnCreate("", "2026-12-14")).toBeUndefined();
  });
});
