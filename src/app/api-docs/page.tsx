import type { Metadata } from "next";
import { SiteFooter } from "@/components/layout/chrome";
import { PublicHeader } from "@/components/layout/public-header";
import { API_TAGS, ENDPOINTS, errorDescription, jsonSchemaOf, type EndpointSpec } from "@/server/http/openapi";

export const metadata: Metadata = { title: "Dokumentacja API" };

type JsonSchema = {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: unknown[];
  anyOf?: JsonSchema[];
  format?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  maxItems?: number;
  default?: unknown;
  description?: string;
  const?: unknown;
};

const METHOD_CLASSES: Record<EndpointSpec["method"], string> = {
  get: "text-ink-muted border-line-strong",
  post: "text-accent border-accent/40",
  patch: "text-warning border-warning/40",
  delete: "text-danger border-danger/40",
};

function typeLabel(schema: JsonSchema): string {
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.enum) return schema.enum.map((v) => JSON.stringify(v)).join(" | ");
  if (schema.anyOf) return schema.anyOf.map(typeLabel).join(" | ");
  if (schema.type === "array") return `${schema.items ? typeLabel(schema.items) : "unknown"}[]`;
  const base = Array.isArray(schema.type) ? schema.type.join(" | ") : (schema.type ?? "any");
  return schema.format ? `${base} (${schema.format})` : base;
}

function constraints(schema: JsonSchema): string {
  const parts: string[] = [];
  if (schema.minLength !== undefined) parts.push(`min. ${schema.minLength} zn.`);
  if (schema.maxLength !== undefined) parts.push(`maks. ${schema.maxLength} zn.`);
  if (schema.maxItems !== undefined) parts.push(`maks. ${schema.maxItems} el.`);
  if (schema.default !== undefined) parts.push(`domyślnie ${JSON.stringify(schema.default)}`);
  if (schema.description) parts.push(schema.description);
  return parts.join(", ");
}

function SchemaTable({ schema }: { schema: JsonSchema }) {
  const properties = Object.entries(schema.properties ?? {});
  if (properties.length === 0) return <p className="text-[13px] text-ink-subtle">{typeLabel(schema)}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[13px]">
        <thead className="text-ink-subtle">
          <tr className="border-b border-line">
            <th scope="col" className="py-1.5 pr-4 font-medium">
              Pole
            </th>
            <th scope="col" className="py-1.5 pr-4 font-medium">
              Typ
            </th>
            <th scope="col" className="py-1.5 font-medium">
              Uwagi
            </th>
          </tr>
        </thead>
        <tbody>
          {properties.map(([name, prop]) => (
            <tr key={name} className="border-b border-line align-top last:border-0">
              <td className="py-1.5 pr-4 font-mono">
                {name}
                {schema.required?.includes(name) ? <span className="text-danger" title="Wymagane"> *</span> : null}
              </td>
              <td className="py-1.5 pr-4 font-mono text-ink-muted">{prop.type === "object" ? "object" : typeLabel(prop)}</td>
              <td className="py-1.5 text-ink-muted">{constraints(prop)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Endpoint({ endpoint }: { endpoint: EndpointSpec }) {
  const auth = endpoint.auth === "session" ? "Wymaga zalogowania (ciasteczko sesji)" : endpoint.auth === "cron" ? "Wymaga nagłówka Authorization: Bearer CRON_SECRET" : "Publiczny";
  return (
    <article className="rounded-xl border border-line bg-surface">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <span className={`rounded border px-1.5 font-mono text-[12px] font-semibold uppercase ${METHOD_CLASSES[endpoint.method]}`}>{endpoint.method}</span>
        <code className="font-mono text-[13px] break-all">{endpoint.path}</code>
        <span className="ml-auto text-[13px] text-ink-muted">{endpoint.summary}</span>
      </header>
      <div className="flex flex-col gap-3 px-4 py-3 text-sm">
        {endpoint.description ? <p className="text-ink-muted">{endpoint.description}</p> : null}
        <p className="text-[13px] text-ink-subtle">{auth}</p>
        {endpoint.body ? (
          <div>
            <h4 className="mb-1 text-[13px] font-medium">Treść żądania (JSON)</h4>
            <SchemaTable schema={jsonSchemaOf(endpoint.body) as JsonSchema} />
          </div>
        ) : null}
        <div>
          <h4 className="mb-1 text-[13px] font-medium">Odpowiedzi</h4>
          <ul className="flex flex-col gap-1 text-[13px]">
            <li>
              <span className="font-mono text-success">{endpoint.success.status}</span> <span className="text-ink-muted">{endpoint.success.description}</span>
            </li>
            {endpoint.errors.map((status) => (
              <li key={status}>
                <span className="font-mono text-ink-subtle">{status}</span> <span className="text-ink-muted">{errorDescription(status)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

export default function ApiDocsPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader showAuthLinks={false} />
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Dokumentacja REST API</h1>
        <div className="mt-3 flex max-w-3xl flex-col gap-2 text-sm text-ink-muted">
          <p>
            Interfejs, z którego korzysta aplikacja. Wszystkie odpowiedzi są w formacie JSON. Uwierzytelnianie odbywa się ciasteczkiem sesji
            (httpOnly) ustawianym przez <code className="font-mono">/api/auth/login</code>, <code className="font-mono">/api/auth/register</code> lub{" "}
            <code className="font-mono">/api/auth/demo</code>.
          </p>
          <p>
            Błędy mają zawsze postać <code className="font-mono">{`{ "error": { "code", "message", "fieldErrors"? } }`}</code>. Osoby spoza zespołu
            dostają 404 dla zasobów projektu. Maszynowo czytelna specyfikacja:{" "}
            <a href="/api/openapi.json" className="rounded font-mono text-accent hover:underline">
              /api/openapi.json
            </a>{" "}
            (OpenAPI 3.1).
          </p>
        </div>

        <nav aria-label="Grupy endpointów" className="mt-6 flex flex-wrap gap-2">
          {API_TAGS.map((tag) => (
            <a key={tag.name} href={`#${tag.name.replace(/\s+/g, "-").toLowerCase()}`} className="rounded-md border border-line px-2.5 py-1 text-[13px] text-ink-muted hover:border-line-strong hover:text-ink">
              {tag.name}
            </a>
          ))}
        </nav>

        {API_TAGS.map((tag) => (
          <section key={tag.name} id={tag.name.replace(/\s+/g, "-").toLowerCase()} className="mt-10 scroll-mt-4">
            <h2 className="text-lg font-semibold">{tag.name}</h2>
            <p className="mt-1 text-sm text-ink-muted">{tag.description}</p>
            <div className="mt-4 flex flex-col gap-3">
              {ENDPOINTS.filter((e) => e.tag === tag.name).map((endpoint) => (
                <Endpoint key={`${endpoint.method} ${endpoint.path}`} endpoint={endpoint} />
              ))}
            </div>
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  );
}
