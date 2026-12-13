import { Menu } from "@mantine/core";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as siteApi from "../api/site";
import { renderWithProviders } from "../test/render";
import { AndroidAppMenuItem } from "./AndroidAppMenuItem";

vi.mock("../api/site");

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
  afterEach(() => vi.unstubAllGlobals());

  it("yayınlanmış sürüm varsa bağlantı alıp indirir", async () => {
    vi.mocked(siteApi.fetchSiteInfo).mockResolvedValue({
      training_mode: false,
      mobile_app: { latest_version: "0.11.0", latest_version_code: 12, min_version: "0.10.0" },
    });
    vi.mocked(siteApi.createMobileAppLink).mockResolvedValue({
      url: "/api/v1/mobile-app/download/?token=abc",
      expires_in: 600,
      version: "0.11.0",
    });
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    renderInMenu();

    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Android uygulamasını indir (0.11.0)" }),
    );
    await vi.waitFor(() =>
      expect(assign).toHaveBeenCalledWith("/api/v1/mobile-app/download/?token=abc"),
    );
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
