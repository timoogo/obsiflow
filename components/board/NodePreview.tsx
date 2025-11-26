import { useNodePreview } from "@/hooks/useNodePreview";
export type NodePreviewProps = {
  flatNodes: any[];
  previewNodeId: string | null;
};

export default function NodePreview({
  flatNodes,
  previewNodeId,
}: NodePreviewProps) {
  const preview = useNodePreview({ flatNodes, previewNodeId });

  if (!preview) return null;

  return (
    <div
      className="pointer-events-none absolute z-50"
      style={preview.style}
    >
      {/* TODO: adapte le rendu au contenu réel du node */}
      <div className="rounded-md border bg-background px-2 py-1 text-xs shadow">
        {preview.node.title ?? "Node"}
      </div>
    </div>
  );
}
