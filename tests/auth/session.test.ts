import { describe, it, expect } from "vitest";
import { mapProfileRow } from "@/lib/auth/session";

describe("mapProfileRow", () => {
  it("normaliza row + role name", () => {
    const p = mapProfileRow(
      { id: "u1", name: "Kaio", email: "k@x", status: "active", role_id: "r1" },
      "admin",
    );
    expect(p).toEqual({ id: "u1", name: "Kaio", email: "k@x", status: "active", role: "admin" });
  });
});
