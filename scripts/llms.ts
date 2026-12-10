/** The package's reading list, in the same order as the website's docs, each page with its size. */
import { readFileSync, writeFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);

/** A file's size in whole kB, as an installed package has it (LF line endings, as Git keeps them). */
function kB(path: string): string {
  const text = readFileSync(new URL(path, ROOT), "utf8").replaceAll("\r\n", "\n");
  return `${Math.max(1, Math.round(new TextEncoder().encode(text).length / 1000))} kB`;
}

export function llmsTxt(): string {
  const manifest: {
    sections: { title: string; items: { title: string; slug: string; description: string }[] }[];
  } = JSON.parse(readFileSync(new URL("docs/manifest.json", ROOT), "utf8"));
  const lines = [
    "# Pairz",
    "",
    "> One app, for people and for AI: people, its own agents and outside assistants use the same Actions, data and rules.",
    "",
    "Look things up as you need them rather than reading every page: `npx pairz docs <topic or name>` prints one section of these pages, or one export's signature, from the installed package.",
    "",
    "## Start here",
    "",
    `- [AGENTS.md](AGENTS.md) (${
      kB("AGENTS.md")
    }): The map for coding agents: how Pairz works, the loop, the rules, and where each is documented.`,
    `- [The API in brief](docs/digest.md) (${
      kB("docs/digest.md")
    }): Every export of every entry point, a line each.`,
    "- [A feature, end to end](docs/guides/the-compiler.md#a-feature-end-to-end): Write a feature, from its data to its tests.",
    "- [Find it, by job](docs/reference.md#find-it-by-job): Find an API by the job it does.",
    "",
  ];
  for (const { title, items } of manifest.sections) {
    lines.push(`## ${title}`, "");
    for (const page of items) {
      const path = `docs/${page.slug}.md`;
      lines.push(`- [${page.title}](${path}) (${kB(path)}): ${page.description}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

if (import.meta.main) writeFileSync(new URL("llms.txt", ROOT), llmsTxt());
