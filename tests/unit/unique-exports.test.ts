import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * #18 AC2: no two modules under src/lib export a function with the same name. With two, a Server
 * Action that needs both has to alias one import, and a wrong auto-import compiles whenever the
 * argument counts happen to line up.
 *
 * The scan reads the syntax only, and sees the two ways src/lib exports a function:
 * `export function f` and `export const f = () => …` (or a function expression). It doesn't see
 * `export { f }`, a default export, or a const built by a call such as `wrap(() => …)`. No function
 * in src/lib is exported those ways today (the consts built by a call are Zod schemas), so the
 * first module that does needs this scan widened.
 */

const LIB = path.resolve(__dirname, "../../src/lib");

/** Every module under src/lib, tests and declaration files left out. */
function libModules(): string[] {
  return readdirSync(LIB, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.endsWith(".d.ts"))
    .sort();
}

/**
 * The functions a module declares and exports: `export function`, and an exported const that holds
 * a function. A re-export (`export { x } from`) declares nothing new, so it isn't counted.
 */
function exportedFunctions(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(path.join(LIB, file), "utf8"),
    ts.ScriptTarget.Latest,
  );
  const names: string[] = [];
  for (const statement of source.statements) {
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
    if (!modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;

    if (ts.isFunctionDeclaration(statement) && statement.name) names.push(statement.name.text);
    if (ts.isVariableStatement(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        const isFunction =
          initializer && (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer));
        if (isFunction && ts.isIdentifier(name)) names.push(name.text);
      }
    }
  }
  return names;
}

describe("#18 AC2: no two modules under src/lib export the same function name", () => {
  it("sees the exported functions it checks", () => {
    // Without this, a scan that found nothing would pass the check below.
    const names = libModules().flatMap(exportedFunctions);
    expect(names).toEqual(expect.arrayContaining(["canViewRequest", "normalize", "transition"]));
  });

  it("finds each exported function name in one module only", () => {
    const modulesByName = new Map<string, string[]>();
    for (const file of libModules()) {
      for (const name of exportedFunctions(file)) {
        modulesByName.set(name, [...(modulesByName.get(name) ?? []), file]);
      }
    }

    const shared = [...modulesByName].filter(([, files]) => files.length > 1);
    expect(Object.fromEntries(shared)).toEqual({});
  });
});
