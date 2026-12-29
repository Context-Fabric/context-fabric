/**
 * Documentation utilities for Context-Fabric API docs
 */
import fs from "fs";
import path from "path";
import type {
  DocModule,
  DocClass,
  DocFunction,
  DocsIndex,
  NavItem,
  NavSection,
  SearchItem,
} from "@/types/docs";

// Read documentation JSON files from the monorepo docs directory at build time
const docsPath = path.join(process.cwd(), "..", "docs", "api");

function loadJson<T>(filename: string): T {
  const filePath = path.join(docsPath, filename);
  const content = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(content) as T;
}

const cfabricDocs = loadJson<DocModule>("cfabric.json");
const mcpDocs = loadJson<DocModule>("cfabric_mcp.json");
const benchmarksDocs = loadJson<DocModule>("cfabric_benchmarks.json");
const index = loadJson<DocsIndex>("index.json");

export const packages: Record<string, DocModule> = {
  cfabric: cfabricDocs as unknown as DocModule,
  cfabric_mcp: mcpDocs as unknown as DocModule,
  cfabric_benchmarks: benchmarksDocs as unknown as DocModule,
};

export const navigation: NavItem[] = index.navigation;

// MDX-based documentation navigation
export const mdxNavigation: NavSection[] = [
  {
    title: "Getting Started",
    type: "manual",
    items: [
      { title: "Installation", path: "/docs/getting-started" },
      { title: "First Corpus", path: "/docs/getting-started/first-corpus" },
      {
        title: "Basic Exploration",
        path: "/docs/getting-started/basic-exploration",
      },
    ],
  },
  {
    title: "Corpora",
    type: "manual",
    items: [
      { title: "Corpus Index", path: "/docs/corpora" },
      { title: "Getting Corpora", path: "/docs/corpora/distribution" },
      { title: "Creating Corpora", path: "/docs/corpora/creating" },
    ],
  },
  {
    title: "Concepts",
    type: "manual",
    items: [
      { title: "Overview", path: "/docs/concepts" },
      { title: "Graph Data Model", path: "/docs/concepts/graph-model" },
      { title: "Section References", path: "/docs/concepts/section-references" },
      {
        title: "Text-Fabric Compatibility",
        path: "/docs/concepts/text-fabric-compat",
      },
      { title: "Architecture", path: "/docs/concepts/architecture" },
    ],
  },
  {
    title: "File Formats",
    type: "manual",
    items: [
      { title: "Overview", path: "/docs/file-formats" },
      { title: "TF Format", path: "/docs/file-formats/tf-format" },
      { title: "CFR Format (v4)", path: "/docs/file-formats/cfm-format" },
    ],
  },
  {
    title: "Core Library",
    type: "manual",
    items: [
      { title: "Overview", path: "/docs/core" },
      { title: "Tutorials Overview", path: "/docs/core/tutorials" },
      {
        title: "Loading Corpora",
        path: "/docs/core/tutorials/loading-corpora",
      },
      {
        title: "Corpus Discovery",
        path: "/docs/core/tutorials/corpus-discovery",
      },
      { title: "Feature Access", path: "/docs/core/tutorials/feature-access" },
      { title: "Navigation", path: "/docs/core/tutorials/navigation" },
      { title: "Search Patterns", path: "/docs/core/tutorials/search-patterns" },
      {
        title: "Working with BHSA",
        path: "/docs/core/tutorials/working-with-bhsa",
      },
    ],
  },
  {
    title: "MCP Server",
    type: "manual",
    items: [
      { title: "Overview", path: "/docs/mcp" },
      { title: "Guides Overview", path: "/docs/mcp/guides" },
      { title: "Server Setup", path: "/docs/mcp/guides/server-setup" },
      { title: "Tools Reference", path: "/docs/mcp/guides/tools" },
      { title: "Agent Context", path: "/docs/mcp/guides/agent-context" },
      { title: "Claude Integration", path: "/docs/mcp/guides/claude-integration" },
      { title: "LangChain Integration", path: "/docs/mcp/guides/langchain-integration" },
      { title: "ChatGPT Integration", path: "/docs/mcp/guides/chatgpt-integration" },
      { title: "AI Workflows", path: "/docs/mcp/guides/ai-workflows" },
      { title: "Tutorials", path: "/docs/mcp/tutorials" },
      {
        title: "Corpus Discovery",
        path: "/docs/mcp/tutorials/corpus-discovery",
      },
      {
        title: "Building Queries",
        path: "/docs/mcp/tutorials/building-queries",
      },
      {
        title: "Analyzing Results",
        path: "/docs/mcp/tutorials/analyzing-results",
      },
    ],
  },
  {
    title: "CACCHT Explorer",
    type: "manual",
    items: [
      { title: "Overview", path: "/docs/explorer" },
      { title: "User Guide", path: "https://caccht.github.io/explorer/" },
    ],
  },
  {
    title: "Resources",
    type: "manual",
    items: [
      { title: "Technical Paper", path: "/docs/paper" },
      { title: "GitHub Repository", path: "https://github.com/Context-Fabric/context-fabric" },
    ],
  },
];

// Combined navigation: MDX sections + API Reference
export const fullNavigation: NavSection[] = [
  ...mdxNavigation,
  {
    title: "API Reference",
    type: "api",
    items: navigation,
  },
];

/**
 * Get a module by package name and path segments
 */
export function getModule(
  packageName: string,
  path: string[]
): DocModule | null {
  const pkg = packages[packageName];
  if (!pkg) return null;

  let current: DocModule = pkg;
  for (const segment of path) {
    const next = current.modules?.[segment];
    if (!next) return null;
    current = next;
  }
  return current;
}

/**
 * Get a class by package name, module path, and class name
 */
export function getClass(
  packageName: string,
  path: string[],
  className: string
): DocClass | null {
  const module = getModule(packageName, path);
  return module?.classes?.[className] ?? null;
}

/**
 * Get a function by package name, module path, and function name
 */
export function getFunction(
  packageName: string,
  path: string[],
  functionName: string
): DocFunction | null {
  const module = getModule(packageName, path);
  return module?.functions?.[functionName] ?? null;
}

/**
 * Resolve a module alias target to a valid API doc href, or null if the target
 * cannot be linked (e.g. an unrendered attribute/constant or stale target).
 */
export function resolveAliasHref(
  packageName: string,
  target: string
): string | null {
  const pkg = packages[packageName];
  if (!pkg || !target) return null;

  const hasOwn = (obj: Record<string, unknown> | undefined, key: string) =>
    obj != null && Object.prototype.hasOwnProperty.call(obj, key);

  const visited = new Set<string>();
  let current = target;

  while (!visited.has(current)) {
    visited.add(current);

    if (current === packageName) {
      return `/docs/api/${packageName}`;
    }
    if (!current.startsWith(`${packageName}.`)) {
      return null;
    }

    const parts = current.slice(packageName.length + 1).split(".");
    if (parts.some((p) => p.length === 0)) {
      return null;
    }

    // Check if the target itself is an existing submodule
    if (getModule(packageName, parts)) {
      return `/docs/api/${packageName}/${parts.join("/")}`;
    }

    // Otherwise check if the target is a class, public function, or alias inside its parent module
    const modParts = parts.slice(0, -1);
    const symbolName = parts[parts.length - 1];
    const parentMod = getModule(packageName, modParts);
    if (!parentMod) {
      return null;
    }

    if (
      hasOwn(parentMod.classes, symbolName) ||
      (!symbolName.startsWith("_") && hasOwn(parentMod.functions, symbolName))
    ) {
      const modSubPath = modParts.length > 0 ? `/${modParts.join("/")}` : "";
      return `/docs/api/${packageName}${modSubPath}#${symbolName}`;
    }

    if (hasOwn(parentMod.aliases, symbolName)) {
      const nextTarget = parentMod.aliases[symbolName]?.target;
      if (typeof nextTarget !== "string" || !nextTarget) {
        return null;
      }
      current = nextTarget;
      continue;
    }

    return null;
  }

  return null;
}

/**
 * Get all packages with their top-level info
 */
export function getPackages(): Array<{
  name: string;
  summary: string;
  path: string;
}> {
  return Object.entries(packages).map(([name, pkg]) => ({
    name,
    summary: pkg.docstring?.summary || "",
    path: `/docs/api/${name}`,
  }));
}

/**
 * Build a flat list of all documentable items for search indexing
 */
export function buildSearchIndex(): SearchItem[] {
  const items: SearchItem[] = [];

  for (const [pkgName, pkg] of Object.entries(packages)) {
    function traverse(mod: DocModule, basePath: string) {
      // Add the module itself
      items.push({
        type: "module",
        name: mod.name,
        path: basePath,
        package: pkgName,
        summary: mod.docstring?.summary || "",
      });

      // Add classes
      for (const [name, cls] of Object.entries(mod.classes || {})) {
        items.push({
          type: "class",
          name,
          path: `${basePath}#${name}`,
          package: pkgName,
          summary: cls.docstring?.summary || "",
        });

        // Add methods
        for (const [methodName, method] of Object.entries(cls.methods || {})) {
          if (methodName.startsWith("_") && methodName !== "__init__") continue;
          items.push({
            type: "method",
            name: `${name}.${methodName}`,
            path: `${basePath}#${name}.${methodName}`,
            package: pkgName,
            summary: method.docstring?.summary || "",
          });
        }
      }

      // Add functions
      for (const [name, fn] of Object.entries(mod.functions || {})) {
        if (name.startsWith("_")) continue;
        items.push({
          type: "function",
          name,
          path: `${basePath}#${name}`,
          package: pkgName,
          summary: fn.docstring?.summary || "",
        });
      }

      // Recurse into submodules
      for (const [name, child] of Object.entries(mod.modules || {})) {
        traverse(child, `${basePath}/${name}`);
      }
    }

    traverse(pkg, `/docs/api/${pkgName}`);
  }

  return items;
}

/**
 * Generate static params for all documentation pages
 */
export function generateAllDocParams(): Array<{
  package: string;
  path: string[];
}> {
  const params: Array<{ package: string; path: string[] }> = [];

  for (const [pkgName, pkg] of Object.entries(packages)) {
    function traverse(mod: DocModule, path: string[]) {
      params.push({ package: pkgName, path });
      for (const [name, child] of Object.entries(mod.modules || {})) {
        traverse(child, [...path, name]);
      }
    }
    traverse(pkg, []);
  }

  return params;
}
