import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import DiffText from "./DiffText";

describe("DiffText", () => {
  it("renders equal, inserted, and deleted tokens distinctly", () => {
    render(
      <DiffText
        tokens={[
          { op: "equal", text: "Built " },
          { op: "delete", text: "backend services" },
          { op: "insert", text: "REST APIs" },
        ]}
      />
    );

    expect(screen.getByText("backend services")).toHaveClass("line-through");
    expect(screen.getByText("REST APIs")).toHaveClass("bg-emerald-100");
    expect(screen.getByText("Built", { exact: false })).toBeInTheDocument();
  });

  it("renders nothing extra for empty token list", () => {
    const { container } = render(<DiffText tokens={[]} />);
    expect(container.querySelector("p")?.textContent).toBe("");
  });
});
