/** The package's reading list, in the same order as the website's docs. */
import { readFileSync, writeFileSync } from "node:fs";

export function llmsTxt(): string {
  const manifest: {
    sections: { title: string; items: { title: string; slug: string; description: string }[] }[];
  } = JSON.parse(readFileSync(new URL("../docs/manifest.json", import.meta.url), "utf8"));
  const lines = [
    "# Pairz",
    "",
    "> One app, for people and for AI: people, its own agents and outside assistants use the same Actions, data and rules.",
    "",
    "## Start here",
    "",
    "- [AGENTS.md](AGENTS.md): The map for coding agents: how Pairz works, the loop, the rules, and where each is documented.",
    "- [A feature, end to end](docs/guides/the-compiler.md#a-feature-end-to-end): Write a feature, from its data to its tests.",
    "- [Find it, by job](docs/reference.md#find-it-by-job): Find an API by the job it does.",
    "",
  ];
  for (const { title, items } of manifest.sections) {
    lines.push(`## ${title}`, "");
    for (const page of items) {
      lines.push(`- [${page.title}](docs/${page.slug}.md): ${page.description}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

if (import.meta.main) writeFileSync(new URL("../llms.txt", import.meta.url), llmsTxt());
