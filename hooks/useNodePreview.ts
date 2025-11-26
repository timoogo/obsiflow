export type UseNodePreviewArgs = {
  flatNodes: any[];
  previewNodeId: string | null;
};

type NodePreviewResult =
  | {
      node: any;
      style: React.CSSProperties;
    }
  | null;

export function useNodePreview({
  flatNodes,
  previewNodeId,
}: UseNodePreviewArgs): NodePreviewResult {
  if (!previewNodeId) return null;

  const node = flatNodes.find((n) => n.id === previewNodeId);

  if (!node || !node.position) return null;

  const { x, y } = node.position as { x: number; y: number };

  return {
    node,
    style: {
      left: x,
      top: y,
    },
  };
}
