import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "fs";
import { join } from "path";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { CurrentUser } from "../api/types";
import { GUIDES, splitGuides } from "../screens/help/guides";
import { GUIDE_SOURCES } from "../screens/help/guides.generated";
import { GuideScreen, HelpScreen, serverUrl } from "../screens/help/HelpScreens";
import { parseInline, parseMarkdown } from "../screens/help/markdown";

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;
const user = (roles: string[]): CurrentUser =>
  ({
    id: 3,
    username: "u",
    full_name: "U",
    email: "",
    roles,
    is_superuser: false,
    is_admin: false,
    access: {},
  }) as unknown as CurrentUser;

const WEB_GUIDES = join(
  __dirname,
  "..",
  "..",
  "..",
  "frontend",
  "src",
  "modules",
  "help",
  "guides",
);

describe("kılavuzlar", () => {
  it("web'deki kılavuzlarla aynıdır (değiştiyse: node scripts/sync-web.mjs)", () => {
    const index = readFileSync(join(WEB_GUIDES, "index.ts"), "utf8");
    const files = [...index.matchAll(/from "\.\/([\w-]+)\.md\?raw"/g)].map((m) => m[1]);
    expect(Object.keys(GUIDE_SOURCES).sort()).toEqual([...files].sort());
    for (const file of files) {
      const web = readFileSync(join(WEB_GUIDES, `${file}.md`), "utf8").replace(/\r\n/g, "\n");
      expect(GUIDE_SOURCES[file]).toBe(web);
    }
    const slugs = [...index.matchAll(/slug: "([\w-]+)"/g)].map((m) => m[1]);
    expect(GUIDES.map((g) => g.slug)).toEqual(slugs);
    for (const guide of GUIDES) expect(guide.content.length).toBeGreaterThan(0);
  });

  it("Markdown'u web'deki gibi böler", () => {
    const blocks = parseMarkdown(
      "# Başlık\n\nBir\niki\n\n- a\n  devam\n- b\n\n1. x\n\n> not\n> sürer\n\n![Resim](/kilavuz/a.jpg)",
    );
    expect(blocks).toEqual([
      { kind: "h", level: 1, text: "Başlık" },
      { kind: "p", text: "Bir iki" },
      { kind: "ul", items: ["a devam", "b"] },
      { kind: "ol", items: ["x"] },
      { kind: "note", text: "not sürer" },
      { kind: "img", alt: "Resim", src: "/kilavuz/a.jpg" },
    ]);
    expect(parseInline("**Kalın** ve `kod` [git](/depo)")).toEqual([
      { kind: "bold", text: "Kalın" },
      { kind: "text", text: " ve " },
      { kind: "code", text: "kod" },
      { kind: "text", text: " " },
      { kind: "link", text: "git", href: "/depo" },
    ]);
    expect(serverUrl("/kilavuz/a.jpg")).toMatch(/^https:\/\/.+\/kilavuz\/a\.jpg$/);
    expect(serverUrl("https://x.y/z")).toBe("https://x.y/z");
  });

  it("önce rolün kılavuzlarını gösterir ve kılavuzu açar", async () => {
    expect(splitGuides(["depo"]).mine.map((g) => g.slug)).toEqual(["genel", "depo", "gecis"]);
    const onOpen = jest.fn();
    await render(wrap(<HelpScreen user={user(["depo"])} onOpen={onOpen} onBack={jest.fn()} />));
    expect(screen.getByText("Rolünüzün kılavuzları")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("help-guide-depo"));
    expect(onOpen).toHaveBeenCalledWith("depo");

    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await render(wrap(<GuideScreen user={user(["depo"])} slug="genel" onBack={jest.fn()} />));
    expect(screen.getByText("Rolünüz için")).toBeTruthy();
    expect(screen.getAllByRole("header").length).toBeGreaterThan(0);
    const links = screen.queryAllByRole("link");
    if (links.length) {
      await fireEvent.press(links[0]);
      expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https?:\/\//));
    }
    open.mockRestore();
  });
});
