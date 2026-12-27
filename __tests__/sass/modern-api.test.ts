import path from "path";
import { fileToClassNames } from "../../lib/sass";

// sass 2 removed `renderSync`. Remove it here too, so that the modern API is
// tested no matter which version of sass is installed.
jest.mock("sass", () => ({
  ...jest.requireActual<typeof import("sass")>("sass"),
  renderSync: undefined,
}));

const styles = path.join(__dirname, "modern-styles");
const dummyStyles = path.join(__dirname, "../dummy-styles");
const implementation = "sass";

describe("fileToClassNames without renderSync (sass 2)", () => {
  it("resolves relative imports, partials and aliases", async () => {
    const result = await fileToClassNames(path.join(styles, "entry.scss"), {
      implementation,
      aliasPrefixes: { "~with": "nested/with", "~": "" },
      includePaths: [styles],
    });

    expect(result).toEqual(["entry", "partial", "relative", "sibling"]);
  });

  it("accepts a file path relative to the working directory", async () => {
    const file = path.relative(
      process.cwd(),
      path.join(dummyStyles, "alias-prefixes.scss")
    );

    const result = await fileToClassNames(file, {
      implementation,
      aliases: { "~fancy-import": "complex" },
      aliasPrefixes: { "~": "nested-styles/" },
    });

    expect(result).toEqual([
      "myCustomClass",
      "nestedAnother",
      "nestedClass",
      "nestedStyles",
      "number1",
      "someStyles",
      "whereSelector",
    ]);
  });

  it("resolves imports and aliases from includePaths", async () => {
    const result = await fileToClassNames(path.join(styles, "load-path.scss"), {
      implementation,
      aliasPrefixes: { "~": "" },
      includePaths: [path.join(styles, "load-path")],
    });

    expect(result).toEqual(["entry", "fromLoadPath"]);
  });

  it("resolves aliases from the working directory", async () => {
    const result = await fileToClassNames(
      path.join(styles, "custom-importer.scss"),
      {
        implementation,
        aliases: {
          virtual: "__tests__/sass/modern-styles/load-path/shared",
        },
      }
    );

    expect(result).toEqual(["entry", "fromLoadPath"]);
  });

  it("prepends additionalData", async () => {
    const result = await fileToClassNames(
      path.join(dummyStyles, "global-variables.scss"),
      { implementation, additionalData: "$global-red: red;" }
    );

    expect(result).toEqual(["globalStyle"]);
  });

  it("compiles the indented syntax", async () => {
    const result = await fileToClassNames(path.join(styles, "indented.sass"), {
      implementation,
    });

    expect(result).toEqual(["indented", "sibling"]);
  });

  it("supports importer objects", async () => {
    const importer = {
      canonicalize: (url: string) =>
        url === "virtual" ? new URL("virtual:styles") : null,
      load: () => ({
        contents: ".virtual { color: red; }",
        syntax: "scss" as const,
      }),
    };
    const file = path.join(styles, "custom-importer.scss");

    expect(await fileToClassNames(file, { implementation, importer })).toEqual([
      "entry",
      "virtual",
    ]);
    expect(
      await fileToClassNames(file, { implementation, importer: [importer] })
    ).toEqual(["entry", "virtual"]);
  });

  it("rejects importer functions with an explanation", async () => {
    await expect(
      fileToClassNames(path.join(styles, "custom-importer.scss"), {
        implementation,
        importer: () => ({ contents: ".virtual { color: red; }" }),
      })
    ).rejects.toThrow("no longer supports");
  });
});
