// Gera docs/modelo-dados.md (diagrama Mermaid erDiagram) a partir de prisma/schema.prisma.
// Rode com `pnpm --filter @caninde/api db:erd` sempre que o schema mudar. A saída é
// determinística: rodar de novo sem mudar o schema não altera o arquivo.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const SCHEMA_PATH = resolve(__dirname, "../prisma/schema.prisma");
const ERD_PATH = resolve(__dirname, "../../../docs/modelo-dados.md");
const INDENT = "    ";

interface Field {
  name: string;
  type: string;
  isOptional: boolean;
  isList: boolean;
  attributes: string;
}

interface Model {
  name: string;
  table: string;
  fields: Field[];
  compositeId: string[];
}

// Linha de campo: nome, tipo (com ? ou []) e atributos.
const FIELD_LINE = /^(\w+)\s+(Unsupported\("[^"]*"\)|\w+)(\?|\[\])?\s*(.*)$/;

// Tipos do banco a partir de @db.*; sem @db, pelo tipo do Prisma.
const PRISMA_TYPES: Record<string, string> = {
  String: "text",
  Boolean: "boolean",
  Int: "integer",
  BigInt: "bigint",
  Float: "double",
  Decimal: "numeric",
  DateTime: "timestamp",
  Json: "jsonb",
  Bytes: "bytea",
};

function parseModels(schema: string): Model[] {
  const models: Model[] = [];
  for (const match of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const [, name = "", body = ""] = match;
    const lines = body
      .split("\n")
      .map((line) => line.replace(/\/\/.*$/, "").trim())
      .filter(Boolean);

    const table = /@@map\("([^"]+)"\)/.exec(body)?.[1] ?? name;
    const compositeId = /@@id\(\[([^\]]+)\]\)/.exec(body)?.[1]?.split(/\s*,\s*/) ?? [];
    const fields = lines.flatMap((line): Field[] => {
      const field = FIELD_LINE.exec(line);
      if (!field || line.startsWith("@@")) {
        return [];
      }
      const [, fieldName = "", type = "", modifier, attributes = ""] = field;
      return [
        {
          name: fieldName,
          type,
          isOptional: modifier === "?",
          isList: modifier === "[]",
          attributes,
        },
      ];
    });
    models.push({ name, table, fields, compositeId });
  }
  return models;
}

function columnName(field: Field): string {
  return /@map\("([^"]+)"\)/.exec(field.attributes)?.[1] ?? field.name;
}

function columnType(field: Field): string {
  const dbType = /@db\.(\w+)/.exec(field.attributes)?.[1];
  if (dbType) {
    return dbType.toLowerCase();
  }
  const unsupported = /^Unsupported\("(\w+)/.exec(field.type)?.[1];
  return unsupported ?? PRISMA_TYPES[field.type] ?? field.type.toLowerCase();
}

function relationFields(field: Field): string[] {
  const fields = /@relation\([^)]*fields:\s*\[([^\]]+)\]/.exec(field.attributes)?.[1];
  return fields ? fields.split(/\s*,\s*/) : [];
}

function foreignKeys(model: Model): Set<string> {
  return new Set(model.fields.flatMap(relationFields));
}

function entity(model: Model, modelNames: Set<string>): string[] {
  const fks = foreignKeys(model);
  const columns = model.fields
    .filter((field) => !modelNames.has(field.type))
    .map((field) => {
      const keys = [
        field.attributes.includes("@id") || model.compositeId.includes(field.name) ? "PK" : "",
        fks.has(field.name) ? "FK" : "",
        field.attributes.includes("@unique") ? "UK" : "",
      ].filter(Boolean);
      const suffix = keys.length > 0 ? ` ${keys.join(", ")}` : "";
      return `${INDENT}${INDENT}${columnType(field)} ${columnName(field)}${suffix}`;
    });
  return [`${INDENT}${model.table} {`, ...columns, `${INDENT}}`];
}

// Uma linha por chave estrangeira: lado pai (um) e lado filho (muitos ou um).
function relations(models: Model[]): string[] {
  const byName = new Map(models.map((model) => [model.name, model]));
  const lines: string[] = [];

  for (const child of models) {
    for (const field of child.fields) {
      const fkFields = relationFields(field);
      const parent = byName.get(field.type);
      if (fkFields.length === 0 || !parent) {
        continue;
      }
      const isRequired = fkFields.every(
        (name) => child.fields.find((candidate) => candidate.name === name)?.isOptional === false,
      );
      const backReference = parent.fields.find((candidate) => candidate.type === child.name);
      const parentSide = isRequired ? "||" : "|o";
      const childSide = backReference?.isList === false ? "o|" : "o{";
      const label = fkFields
        .map((name) => child.fields.find((candidate) => candidate.name === name))
        .map((fk) => (fk ? columnName(fk) : ""))
        .join(", ");
      lines.push(
        `${INDENT}${parent.table} ${parentSide}--${childSide} ${child.table} : "${label}"`,
      );
    }
  }
  return lines;
}

function render(models: Model[]): string {
  const modelNames = new Set(models.map((model) => model.name));
  const diagram = [
    "erDiagram",
    ...models.flatMap((model) => entity(model, modelNames)),
    "",
    ...relations(models),
  ];

  return [
    "# Modelo de dados",
    "",
    "<!-- Gerado por `pnpm --filter @caninde/api db:erd` a partir de apps/api/prisma/schema.prisma. Não edite à mão. -->",
    "",
    "Tabelas do PostgreSQL e as chaves estrangeiras entre elas. Constraints CHECK e índices ficam nas migrações em `apps/api/prisma/migrations/`.",
    "",
    "```mermaid",
    ...diagram,
    "```",
    "",
  ].join("\n");
}

const models = parseModels(readFileSync(SCHEMA_PATH, "utf8"));
writeFileSync(ERD_PATH, render(models), "utf8");
process.stdout.write(`ERD com ${models.length} tabelas gravado em docs/modelo-dados.md\n`);
