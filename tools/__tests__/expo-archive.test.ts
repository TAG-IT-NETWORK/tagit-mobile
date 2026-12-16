import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// SDK 52 loads the archive module through a generated default import. A successful
// Metro build alone doesn't exercise either extraction path. Revisit the pnpm
// patch when upgrading the CLI.
jest.mock("@expo/spawn-async", () => jest.fn().mockRejectedValue(new Error("no system tar")));

it("unpacks local Expo templates and supports the JS archive fallback", async () => {
  const { create } = require("tar");
  const { extractLocalNpmTarballAsync } = require("@expo/cli/build/src/utils/npm");
  const { extractAsync } = require("@expo/cli/build/src/utils/tar");
  const root = await mkdtemp(join(tmpdir(), "expo-archive-"));
  try {
    const file = join(root, "template.tgz");
    await mkdir(join(root, "package"));
    await writeFile(join(root, "package", "gitignore"), "sample");
    await create({ cwd: root, file, gzip: true }, ["package"]);

    const template = join(root, "template");
    await extractLocalNpmTarballAsync(file, { cwd: template, strip: 1 });
    expect(await readFile(join(template, ".gitignore"), "utf8")).toBe("sample");

    const fallback = join(root, "fallback");
    await mkdir(fallback);
    await extractAsync(file, fallback);
    if (process.platform !== "win32") {
      expect(require("@expo/spawn-async")).toHaveBeenCalledWith(
        "tar", expect.any(Array), expect.any(Object),
      );
    }
    expect(await readFile(join(fallback, "package", "gitignore"), "utf8")).toBe("sample");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
