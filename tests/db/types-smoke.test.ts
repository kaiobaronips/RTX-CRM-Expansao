import { describe, it, expect } from "vitest";
import type { Database } from "@/lib/supabase/types";

describe("tipos gerados", () => {
  it("expõe a tabela branches", () => {
    type Branch = Database["public"]["Tables"]["branches"]["Row"];
    const sample: Pick<Branch, "tier"> = { tier: "A" };
    expect(sample.tier).toBe("A");
  });
});
