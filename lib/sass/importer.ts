import { SyncImporter } from "node-sass";
import path from "path";
import {
  LegacySyncImporter,
  FileImporter as SassFileImporter,
  Importer as SassImporter,
} from "sass";
import { fileURLToPath, pathToFileURL } from "url";

// Hacky way to merge both dart-sass and node-sass importer definitions.
type Importer = LegacySyncImporter & SyncImporter;

// Importers for the modern Dart Sass API, the only kind that sass 2 supports.
type ModernImporter = SassImporter<"sync"> | SassFileImporter<"sync">;

export { Importer, ModernImporter };

export interface Aliases {
  [index: string]: string;
}

interface AliasImporterOptions {
  aliases: Aliases;
  aliasPrefixes: Aliases;
}

/**
 * Replace an aliased import, or return null if no alias matches.
 */
const resolveAlias = (
  url: string,
  { aliases, aliasPrefixes }: AliasImporterOptions
): string | null => {
  if (url in aliases) {
    return aliases[url];
  }

  const prefixMatch = Object.keys(aliasPrefixes).find((prefix) =>
    url.startsWith(prefix)
  );

  if (prefixMatch) {
    return aliasPrefixes[prefixMatch] + url.substr(prefixMatch.length);
  }

  return null;
};

/**
 * Construct a SASS importer to create aliases for imports.
 */
export const aliasImporter =
  (options: AliasImporterOptions): Importer =>
  (url: string) => {
    const file = resolveAlias(url, options);

    return file === null ? null : { file };
  };

export interface SASSImporterOptions {
  aliases?: Aliases;
  aliasPrefixes?: Aliases;
  importer?: Importer | ModernImporter | (Importer | ModernImporter)[];
}

const toArray = (
  importer: SASSImporterOptions["importer"]
): (Importer | ModernImporter)[] => {
  if (!importer) {
    return [];
  }

  return Array.isArray(importer) ? importer : [importer];
};

const isLegacyImporter = (
  importer: Importer | ModernImporter
): importer is Importer => typeof importer === "function";

/**
 * Construct custom SASS importers based on options.
 *
 *  - Given aliases and alias prefix options, add a custom alias importer.
 *  - Given custom SASS importer(s), append to the list of importers.
 */
export const customImporters = ({
  aliases = {},
  aliasPrefixes = {},
  importer,
}: SASSImporterOptions): Importer[] => {
  const importers = toArray(importer);

  if (!importers.every(isLegacyImporter)) {
    throw new Error(
      "The `importer` option contains an importer object, which requires sass 2. Use an importer function with node-sass and sass 1."
    );
  }

  return [aliasImporter({ aliases, aliasPrefixes }), ...importers];
};

interface ModernImportersOptions extends SASSImporterOptions {
  /** The file being compiled. */
  file: string;
  /** The directories to search after the directory of the importing file. */
  loadPaths: string[];
}

/**
 * Sass passes percent-encoded URLs to modern importers, but aliases are paths.
 */
const decodeUrl = (url: string): string => {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
};

/**
 * Same as `customImporters`, but for the modern Dart Sass API.
 *
 * A modern importer can only suggest a single location. When Sass doesn't find
 * a stylesheet there it moves on to the next importer, so add one alias
 * importer for each directory that the legacy API would have searched.
 */
export const modernImporters = ({
  aliases = {},
  aliasPrefixes = {},
  importer,
  file,
  loadPaths,
}: ModernImportersOptions): ModernImporter[] => {
  const importers = toArray(importer).map((item) => {
    if (isLegacyImporter(item)) {
      throw new Error(
        "The `importer` option contains an importer function, which sass 2 no longer supports. Convert it to an importer object (https://sass-lang.com/documentation/js-api/interfaces/importer/) or use sass 1."
      );
    }

    return item;
  });

  const aliasImporterFor = (directory?: string): ModernImporter => ({
    findFileUrl: (url, { containingUrl }) => {
      const target = resolveAlias(decodeUrl(url), { aliases, aliasPrefixes });

      if (target === null) {
        return null;
      }

      const importingFile =
        containingUrl?.protocol === "file:"
          ? fileURLToPath(containingUrl)
          : file;

      return pathToFileURL(
        path.resolve(directory ?? path.dirname(importingFile), target)
      );
    },
  });

  return [
    aliasImporterFor(),
    ...loadPaths.map((loadPath) => aliasImporterFor(loadPath)),
    ...importers,
  ];
};
