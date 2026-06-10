export function renderTemplate(template: string, context: Record<string, string | null | undefined>) {
  return template.replace(/{{\s*([a-zA-Z0-9_]+)\s*}}/g, (_, key: string) => {
    const value = context[key];
    return value ?? "";
  });
}
