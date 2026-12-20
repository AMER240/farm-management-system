import { describe, expect, it } from "vitest";
import { getNavGroups, isActivePath } from "./navigation";

const hrefs = (...args: Parameters<typeof getNavGroups>) =>
  getNavGroups(...args).flatMap((group) => group.items.map((item) => item.href));

describe("getNavGroups", () => {
  it("shows user management to ADMIN only", () => {
    expect(hrefs("ADMIN")).toContain("/users");
    expect(hrefs("MANAGER")).not.toContain("/users");
  });

  it("hides dashboard and reports from WORKER and drops empty groups", () => {
    expect(hrefs("WORKER")).not.toContain("/dashboard");
    expect(hrefs("WORKER")).not.toContain("/reports");
    expect(hrefs("WORKER")).toContain("/tasks");
    expect(getNavGroups("WORKER").map((group) => group.label)).not.toContain("Yönetim");
  });
});

it("marks detail pages as part of their section, not similar names", () => {
  expect(isActivePath("/plantings/123", "/plantings")).toBe(true);
  expect(isActivePath("/plantings-old", "/plantings")).toBe(false);
});
