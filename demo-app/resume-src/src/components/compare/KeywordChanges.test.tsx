import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import KeywordChanges from "./KeywordChanges";

describe("KeywordChanges", () => {
  it("shows counts and status labels for each bucket", () => {
    render(
      <KeywordChanges
        changes={{
          added: [{ keyword: "Node.js", status: "terminology_normalization", note: null }],
          retained: ["PostgreSQL"],
          removed: ["PHP"],
        }}
      />
    );

    expect(screen.getByText(/Added \(1\)/)).toBeInTheDocument();
    expect(screen.getByText("Node.js")).toBeInTheDocument();
    expect(screen.getByText(/Terminology rephrasing/)).toBeInTheDocument();
    expect(screen.getByText("PostgreSQL")).toBeInTheDocument();
    expect(screen.getByText("PHP")).toBeInTheDocument();
  });

  it("shows empty-state copy when a bucket has no items", () => {
    render(<KeywordChanges changes={{ added: [], retained: [], removed: [] }} />);
    expect(screen.getByText("No new keywords introduced.")).toBeInTheDocument();
    expect(screen.getByText("Nothing to show.")).toBeInTheDocument();
    expect(screen.getByText("Nothing removed.")).toBeInTheDocument();
  });
});
