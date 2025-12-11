import type {
  BaseContext,
  BaseCreateArgs,
  BaseDeleteArgs,
  BaseDuplicateArgs,
  BaseModifyArgs,
  BaseMoveArgs,
  ResourceDomain,
} from "@/actions/actions.base";
import {
  type BoardState,
  type CardCreatePayload,
  type CardModifyPatch,
  createCardPure,
  deleteCardPure,
  duplicateCardPure,
  modifyCardPure,
  moveCardPure,
} from "@/domain/card.domain";

type CardContext = BaseContext<BoardState>;

function ensureColumnId(args: BaseCreateArgs<CardCreatePayload>): string {
  if (!args.parentId) {
    throw new Error("Card create action requires a column parentId.");
  }
  return args.parentId;
}

function applyCreate(
  ctx: CardContext,
  args: BaseCreateArgs<CardCreatePayload>
): CardContext {
  const columnId = ensureColumnId(args);
  const nextState = createCardPure(ctx.state, {
    columnId,
    position: args.position,
    ...args.payload,
  });
  return {
    ...ctx,
    state: nextState,
  };
}

function applyMove(ctx: CardContext, args: BaseMoveArgs): CardContext {
  const nextState = moveCardPure(ctx.state, {
    cardId: args.resourceId,
    toColumnId: args.toParentId,
    position: args.position,
  });
  return {
    ...ctx,
    state: nextState,
  };
}

function applyDuplicate(
  ctx: CardContext,
  args: BaseDuplicateArgs
): CardContext {
  const nextState = duplicateCardPure(ctx.state, {
    cardId: args.resourceId,
    toColumnId: args.toParentId,
    position: args.position,
  });
  return {
    ...ctx,
    state: nextState,
  };
}

function applyDelete(ctx: CardContext, args: BaseDeleteArgs): CardContext {
  const nextState = deleteCardPure(ctx.state, {
    cardId: args.resourceId,
    hardDelete: Boolean(args.hardDelete),
  });
  return {
    ...ctx,
    state: nextState,
  };
}

function applyModify(
  ctx: CardContext,
  args: BaseModifyArgs<CardModifyPatch>
): CardContext {
  const nextState = modifyCardPure(ctx.state, {
    cardId: args.resourceId,
    title: args.patch.title,
    yaml: args.patch.yaml,
  });
  return {
    ...ctx,
    state: nextState,
  };
}

export const CardDomainInstance: ResourceDomain<
  BoardState,
  CardCreatePayload,
  CardModifyPatch
> = {
  create: applyCreate,
  move: applyMove,
  duplicate: applyDuplicate,
  delete: applyDelete,
  modify: applyModify,
};
