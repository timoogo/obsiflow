export type TemplateVariableType = "text" | "number" | "boolean" | "select";

export type TemplateVariableOption = {
  value: string;
  label: string;
};

export type TemplateVariableDefinition = {
  key: string;
  id: string;
  label: string;
  type: TemplateVariableType;
  required?: boolean;
  description?: string | null;
  defaultValue?: string | number | boolean | null;
  options?: TemplateVariableOption[];
  
};

export type TemplateModuleInstance = {
  id: string;
  moduleType: string;
  bindings: Record<string, unknown>;
};

export type CardTemplateMetadata = {
  id: string;
  label: string;
  description?: string | null;
  type: string;
};

export type CardTemplateDefinition = CardTemplateMetadata & {
  variables: TemplateVariableDefinition[];
  modules: TemplateModuleInstance[];
  layout: string;
};

export type CardTemplateSummary = {
  id: string;
  label: string;
  description?: string | null;
  variables: TemplateVariableDefinition[];
};

export type ModulePropType =
  | TemplateVariableType
  | "json";

export type ModulePropSchema = {
  type: ModulePropType;
  required?: boolean;
  default?: unknown;
};

export type ModuleTemplateDefinition = {
  id: string;
  label: string;
  description?: string | null;
  schema?: {
    props?: Record<string, ModulePropSchema>;
  };
  ui?: Record<string, unknown>;
};

export type ResolvedModuleInstance = {
  id: string;
  moduleType: string;
  props: Record<string, unknown>;
  definition: ModuleTemplateDefinition;
};

export type RenderedCardTemplate = {
  templateId: string;
  title: string;
  type: string;
  content: string;
  metadata: {
    template: CardTemplateMetadata;
    variables: Record<string, unknown>;
    modules: ResolvedModuleInstance[];
  };
};
