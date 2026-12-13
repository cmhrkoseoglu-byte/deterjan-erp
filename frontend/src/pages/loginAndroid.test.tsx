import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as authApi from "../api/auth";
import * as siteApi from "../api/site";
import { httpError } from "../test/fixtures";
import { renderApp } from "../test/render";

vi.mock("../api/auth");
vi.mock("../api/site", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/site")>()),
  fetchSiteInfo: vi.fn(),
}));

describe("giriş sayfasında Android uygulaması", () => {
  it("yayınlanmış sürüm varsa oturumsuz indirme bağlantısı gösterir", async () => {
    vi.mocked(authApi.fetchCsrf).mockResolvedValue();
    vi.mocked(authApi.fetchMe).mockRejectedValue(httpError(401));
    vi.mocked(siteApi.fetchSiteInfo).mockResolvedValue({
      training_mode: false,
      mobile_app: { latest_version: "0.11.0", latest_version_code: 12, min_version: "0.11.0" },
    });
    renderApp("/login");

    const link = await screen.findByRole("link", { name: "Android uygulamasını indir (0.11.0)" });
    expect(link).toHaveAttribute("href", "/api/v1/mobile-app/download/");
  });

  it("yayın yoksa bağlantı yok", async () => {
    vi.mocked(authApi.fetchCsrf).mockResolvedValue();
    vi.mocked(authApi.fetchMe).mockRejectedValue(httpError(401));
    vi.mocked(siteApi.fetchSiteInfo).mockResolvedValue({ training_mode: false, mobile_app: null });
    renderApp("/login");

    await screen.findByLabelText("Kullanıcı adı");
    await vi.waitFor(() => expect(siteApi.fetchSiteInfo).toHaveBeenCalled());
    expect(screen.queryByRole("link", { name: /Android/ })).not.toBeInTheDocument();
  });
});
