import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ENDPOINTS, buildOpenApiDocument } from "@/server/http/openapi";

const API_DIR = path.join(process.cwd(), "src", "app", "api");

/** Every (method, path) actually implemented by a route.ts file under src/app/api. */
function implementedEndpoints(): string[] {
  const files = readdirSync(API_DIR, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts"));
  const result: string[] = [];
  for (const file of files) {
    const segments = path.dirname(file).split(path.sep).filter((s) => s !== ".");
    const apiPath = `/api/${segments.map((s) => s.replace(/^\[(.+)\]$/, "{$1}")).join("/")}`;
    if (apiPath === "/api/openapi.json") continue; // the spec does not describe itself
    const source = readFileSync(path.join(API_DIR, file), "utf8");
    for (const [, method] of source.matchAll(/export (?:const|async function|function) (GET|POST|PATCH|DELETE)\b/g)) {
      result.push(`${method!.toLowerCase()} ${apiPath}`);
    }
  }
  return result.sort();
}

describe("OpenAPI document", () => {
  it("documents exactly the endpoints that exist", () => {
    const documented = ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort();
    expect(documented).toEqual(implementedEndpoints());
  });

  it("is a well-formed OpenAPI 3.1 document", () => {
    const doc = buildOpenApiDocument("http://localhost:3000");
    expect(doc.openapi).toBe("3.1.0");
    expect(Object.keys(doc.paths).length).toBeGreaterThan(20);
    const createTask = doc.paths["/api/projects/{projectId}/tasks"]!.post as {
      requestBody: { content: { "application/json": { schema: { properties: Record<string, unknown>; required: string[] } } } };
      parameters: Array<{ name: string }>;
    };
    expect(createTask.parameters.map((p) => p.name)).toEqual(["projectId"]);
    const schema = createTask.requestBody.content["application/json"].schema;
    expect(Object.keys(schema.properties)).toContain("title");
    expect(schema.required).toContain("title");
  });

  it("documents 429 with Retry-After for the rate-limited auth endpoints", () => {
    const doc = buildOpenApiDocument();
    for (const path of ["/api/auth/register", "/api/auth/demo", "/api/auth/login"]) {
      const operation = doc.paths[path]!.post as { description: string; responses: Record<string, { headers?: Record<string, unknown> }> };
      expect(operation.responses["429"], path).toBeDefined();
      expect(operation.responses["429"]!.headers).toHaveProperty("Retry-After");
    }
    const demo = doc.paths["/api/auth/demo"]!.post as { description: string };
    expect(demo.description).toContain("Limit: 10 na 60 min z jednego adresu IP");
  });
});
