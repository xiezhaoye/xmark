/**
 * ExplorerViewToggle — one persisted list/columns preference for both surfaces.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSettingsStore } from "@/stores/settingsStore";
import { ExplorerViewToggle } from "./ExplorerViewToggle";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

beforeEach(() => {
  useSettingsStore.setState({
    general: { ...useSettingsStore.getState().general, fileExplorerView: "columns" },
  });
});

describe("ExplorerViewToggle", () => {
  it("marks the current view as pressed", () => {
    render(<ExplorerViewToggle />);
    expect(screen.getByRole("button", { name: "explorer.viewColumns" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "explorer.viewList" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("persists the chosen view", async () => {
    const user = userEvent.setup();
    render(<ExplorerViewToggle />);
    await user.click(screen.getByRole("button", { name: "explorer.viewList" }));
    expect(useSettingsStore.getState().general.fileExplorerView).toBe("list");
  });
});
