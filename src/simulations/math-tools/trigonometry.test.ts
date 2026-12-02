import { describe, expect, it } from "vitest";
import { exactHtml } from "./trigonometry";

describe("valeurs exactes des angles remarquables", () => {
  // Polycopié, « Rappels de trigonométrie » : valeurs de sin et cos en 0, π/4, π/3, π/2…
  it("écrit les quotients en fraction empilée, signe devant", () => {
    const fraction = (top: string, bottom: string) => `<span class="math-fraction"><span>${top}</span><span>${bottom}</span></span>`;
    expect(exactHtml("√2/2")).toBe(fraction("√2", "2"));
    expect(exactHtml("−√3/3")).toBe(`−${fraction("√3", "3")}`);
    expect(exactHtml("3π/4")).toBe(fraction("3π", "4"));
  });

  it("laisse les valeurs entières telles quelles", () => {
    expect(exactHtml("1")).toBe("1");
    expect(exactHtml("−1")).toBe("−1");
    expect(exactHtml("√3")).toBe("√3");
    expect(exactHtml("π")).toBe("π");
  });
});
