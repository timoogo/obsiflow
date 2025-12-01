export type TemplateVariableType = "text" | "number" | "boolean" | "select" | "markdown";

export type TemplateVariableOption = {
  value: string;
  label: string;
};

export type TemplateVariableDefinition = {
  key: string;
  label: string;
  type: TemplateVariableType;
  required?: boolean;
  defaultValue?: string | number | boolean | null;
  options?: TemplateVariableOption[];
  description?: string;
};

export type ModuleFieldDefinition = {
  name: string;
  type: TemplateVariableType | "list";
  label: string;
  required?: boolean;
  description?: string;
  options?: TemplateVariableOption[];
  defaultValue?: unknown;
};

export type ModuleTemplateDefinition = {
  id: string;
  label: string;
  description?: string;
  fields: ModuleFieldDefinition[];
  ui?: Record<string, unknown>;
};

export type ModuleTemplateInstance = {
  id: string;
  moduleType: string;
  bindings: Record<string, unknown>;
};

export type CardTemplateMetadata = {
  id: string;
  label: string;
  description?: string;
  type: string;
  variables: TemplateVariableDefinition[];
};

export type CardTemplateDefinition = CardTemplateMetadata & {
  modules: ModuleTemplateInstance[];
  layout: string;
};

export type RenderedCardTemplate = {
  type: string;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
};

export type CardTemplateSummary = CardTemplateMetadata;
