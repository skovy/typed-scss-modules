import path from "path";
import sass from "sass";
import { pathToFileURL } from "url";
import { Implementations, getImplementation } from "../implementations";
import {
  SASSImporterOptions,
  customImporters,
  modernImporters,
} from "./importer";

interface CompileOptions extends SASSImporterOptions {
  file: string;
  data: string;
  includePaths: string[];
  implementation: Implementations;
}

const getSyntax = (file: string): sass.Syntax => {
  switch (path.extname(file)) {
    case ".sass":
      return "indented";
    case ".css":
      return "css";
    default:
      return "scss";
  }
};

/**
 * Compile the contents of a file to CSS.
 *
 * The legacy `renderSync` is used whenever it exists because it is the only API
 * of node-sass, and because custom importer functions don't work without it.
 * It was removed in sass 2, which only has the modern `compileString`.
 */
export const compile = ({
  file,
  data,
  includePaths,
  implementation,
  ...importerOptions
}: CompileOptions): string => {
  const sassImplementation = getImplementation(implementation);

  if (typeof sassImplementation.renderSync === "function") {
    return sassImplementation
      .renderSync({
        file,
        data,
        includePaths,
        importer: customImporters(importerOptions),
      })
      .css.toString();
  }

  // The legacy API always searches the working directory first.
  const loadPaths = [process.cwd(), ...includePaths];

  return (sassImplementation as typeof sass).compileString(data, {
    // Required to resolve imports relative to the file.
    url: pathToFileURL(file),
    syntax: getSyntax(file),
    loadPaths,
    importers: modernImporters({ ...importerOptions, file, loadPaths }),
  }).css;
};
