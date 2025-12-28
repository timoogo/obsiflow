"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

type OpenInObsidianButtonProps = {
  projectId: string;
  relativePath: string;
};

export default function OpenInObsidianButton({
  projectId,
  relativePath,
}: OpenInObsidianButtonProps) {
  const [isOpening, setIsOpening] = useState(false);

  const handleClick = async () => {
    if (isOpening) return;
    setIsOpening(true);
    try {
      const response = await fetch("/api/obsidian/open-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, relativePath }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        console.error("[resources] open in obsidian failed", payload);
      }
    } catch (error) {
      console.error("[resources] open in obsidian failed", error);
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleClick}
      disabled={isOpening}
    >
      {isOpening ? "Ouverture..." : "Ouvrir dans Obsidian"}
    </Button>
  );
}
