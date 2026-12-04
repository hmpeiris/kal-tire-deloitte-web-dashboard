export interface FieldDefinition { referenceName: string; name: string }

/** Match a field by reference name or display name, ignoring case and spaces. */
export function findField(fields: FieldDefinition[], wanted: string): string | null {
  const key = (value: string) => value.replace(/\s+/g, "").toLocaleLowerCase();
  return fields.find((field) => [field.referenceName, field.name].some((v) => key(v ?? "") === key(wanted)))
    ?.referenceName ?? null;
}

const FUNCTIONAL_AREA_NAME = "Functional Area";

/** Names to try for the functional area field: the configured one (quotes stripped), then the default. */
export function functionalAreaNames(configured = process.env.ADO_FUNCTIONAL_AREA_FIELD ?? ""): string[] {
  const name = configured.trim().replace(/^(["'])(.*)\1$/, "$2").trim();
  return [...new Set([name, FUNCTIONAL_AREA_NAME].filter(Boolean))];
}
