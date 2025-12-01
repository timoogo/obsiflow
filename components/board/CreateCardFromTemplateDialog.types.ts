import type { TemplateVariableDefinition } from "@/core/template-renderer";

export type TemplateVariableFormValue = {
  definition: TemplateVariableDefinition;
  value: unknown;
};
