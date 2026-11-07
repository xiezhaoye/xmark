/**
 * FileExplorerListHeader — the list view's three sortable columns.
 *
 * Behaviour under test: each column is a button under a columnheader, the
 * active one carries aria-sort in the current direction, and clicking a header
 * asks for that key (the caller flips the direction).
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FileExplorerListHeader } from "./FileExplorerListHeader";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("FileExplorerListHeader", () => {
  it("exposes three sortable column headers", () => {
    render(<FileExplorerListHeader sortKey="name" direction="asc" onSort={() => {}} />);
    const headers = screen.getAllByRole("columnheader");
    expect(headers).toHaveLength(3);
    expect(headers[0]).toHaveAttribute("aria-sort", "ascending");
    expect(headers[1]).toHaveAttribute("aria-sort", "none");
    expect(headers[2]).toHaveAttribute("aria-sort", "none");
  });

  it("reports the descending direction on the active column", () => {
    render(<FileExplorerListHeader sortKey="size" direction="desc" onSort={() => {}} />);
    expect(screen.getAllByRole("columnheader")[2]).toHaveAttribute("aria-sort", "descending");
  });

  it("asks for the column that was clicked", async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(<FileExplorerListHeader sortKey="name" direction="asc" onSort={onSort} />);
    await user.click(screen.getByRole("button", { name: "explorer.modified" }));
    expect(onSort).toHaveBeenCalledWith("modified");
  });
});
