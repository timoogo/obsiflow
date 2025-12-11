import { CardDomainInstance } from "@/domain/card.adapter";
import type {
  BoardState,
  CardCreatePayload,
  CardModifyPatch,
} from "@/domain/card.domain";

export type SourceKind = "cli" | "keyboard" | "ui";

export type Position =
  | { kind: "top" }
  | { kind: "bottom" }
  | { kind: "index"; index: number }
  | { kind: "before"; id: string }
  | { kind: "after"; id: string };

export interface BaseContext<S> {
  source: SourceKind;
  state: S;
}

export interface BaseCreateArgs<Payload> {
  parentId?: string;
  position?: Position;
  payload: Payload;
}

export interface BaseMoveArgs {
  resourceId: string;
  toParentId?: string;
  position?: Position;
}

export interface BaseDuplicateArgs {
  resourceId: string;
  toParentId?: string;
  position?: Position;
}

export interface BaseDeleteArgs {
  resourceId: string;
  hardDelete?: boolean;
}

export interface BaseModifyArgs<Patch> {
  resourceId: string;
  patch: Patch;
}

export type Verb = "create" | "move" | "duplicate" | "delete" | "modify";

export type Resource = "card" | "epic" | "flow";

// TODO: replace placeholder state types with the real domain models for epics/flows.
type EpicState = unknown;
type FlowState = unknown;

// TODO: replace placeholder payload/patch types with resource-specific definitions.
type EpicCreatePayload = unknown;
type FlowCreatePayload = unknown;
type EpicModifyPatch = unknown;
type FlowModifyPatch = unknown;

export type ResourceStateMap = {
  card: BoardState;
  epic: EpicState;
  flow: FlowState;
};

type ResourceCreatePayloadMap = {
  card: CardCreatePayload;
  epic: EpicCreatePayload;
  flow: FlowCreatePayload;
};

type ResourceModifyPatchMap = {
  card: CardModifyPatch;
  epic: EpicModifyPatch;
  flow: FlowModifyPatch;
};

export type BaseActionContext<R extends Resource> = BaseContext<
  ResourceStateMap[R]
>;

export interface ResourceDomain<S, CreatePayload, ModifyPatch> {
  create(
    ctx: BaseContext<S>,
    args: BaseCreateArgs<CreatePayload>,
  ): BaseContext<S>;
  move(ctx: BaseContext<S>, args: BaseMoveArgs): BaseContext<S>;
  duplicate(ctx: BaseContext<S>, args: BaseDuplicateArgs): BaseContext<S>;
  delete(ctx: BaseContext<S>, args: BaseDeleteArgs): BaseContext<S>;
  modify(
    ctx: BaseContext<S>,
    args: BaseModifyArgs<ModifyPatch>,
  ): BaseContext<S>;
}

type DomainRegistryShape = {
  [R in Resource]?: ResourceDomain<
    ResourceStateMap[R],
    ResourceCreatePayloadMap[R],
    ResourceModifyPatchMap[R]
  >;
};

export const DomainRegistry: DomainRegistryShape = {};

DomainRegistry.card = CardDomainInstance;

type ActionArgsByVerb<R extends Resource> = {
  create: BaseCreateArgs<ResourceCreatePayloadMap[R]>;
  move: BaseMoveArgs;
  duplicate: BaseDuplicateArgs;
  delete: BaseDeleteArgs;
  modify: BaseModifyArgs<ResourceModifyPatchMap[R]>;
};

export function runBaseAction<R extends Resource, V extends Verb>(
  resource: R,
  verb: V,
  ctx: BaseActionContext<R>,
  args: ActionArgsByVerb<R>[V],
): BaseActionContext<R> {
  const domain = DomainRegistry[resource];

  if (!domain) {
    throw new Error(`No domain registered for resource "${resource}".`);
  }

  switch (verb) {
    case "create":
      return domain.create(
        ctx,
        args as ActionArgsByVerb<R>["create"],
      ) as BaseActionContext<R>;
    case "move":
      return domain.move(
        ctx,
        args as ActionArgsByVerb<R>["move"],
      ) as BaseActionContext<R>;
    case "duplicate":
      return domain.duplicate(
        ctx,
        args as ActionArgsByVerb<R>["duplicate"],
      ) as BaseActionContext<R>;
    case "delete":
      return domain.delete(
        ctx,
        args as ActionArgsByVerb<R>["delete"],
      ) as BaseActionContext<R>;
    case "modify":
      return domain.modify(
        ctx,
        args as ActionArgsByVerb<R>["modify"],
      ) as BaseActionContext<R>;
    default:
      // Exhaustive check for Verb.
      throw new Error(`Unsupported verb "${verb}" for resource "${resource}".`);
  }
}
