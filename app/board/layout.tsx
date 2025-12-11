import type { ReactNode } from "react";

import { CommandBubble } from "@/components/CommandBubble";

type BoardLayoutProps = {
  children: ReactNode;
};

export default function BoardLayout({ children }: BoardLayoutProps) {
  return (
    <div className="relative min-h-screen">
      {children}
      <CommandBubble className="z-50" />
    </div>
  );
}
