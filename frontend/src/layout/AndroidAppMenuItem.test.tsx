import { Menu } from "@mantine/core";
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as siteApi from "../api/site";
import { renderWithProviders } from "../test/render";
import { AndroidAppMenuItem } from "./AndroidAppMenuItem";

vi.mock("../api/site", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/site")>()),
  fetchSiteInfo: vi.fn(),
}));

function renderInMenu() {
  renderWithProviders(
    <Menu opened>
      <Menu.Target>
        <button type="button">menü</button>
      </Menu.Target>
      <Menu.Dropdown>
        <AndroidAppMenuItem />
      </Menu.Dropdown>
    </Menu>,
  );
}

describe("Android uygulamasını indir", () => {
  it("yayınlanmış sürüm varsa indirme adresine bağlanır", async () => {
    vi.mocked(siteApi.fetchSiteInfo).mockResolvedValue({
      training_mode: false,
      mobile_app: { latest_version: "0.11.0", latest_version_code: 12, min_version: "0.10.0" },
    });
    renderInMenu();

    const item = await screen.findByRole("menuitem", {
      name: "Android uygulamasını indir (0.11.0)",
    });
    expect(item).toHaveAttribute("href", "/api/v1/mobile-app/download/");
  });

  it("yayınlanmış sürüm yoksa görünmez", async () => {
    const spy = vi
      .mocked(siteApi.fetchSiteInfo)
      .mockResolvedValue({ training_mode: false, mobile_app: null });
    renderInMenu();
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });
});
