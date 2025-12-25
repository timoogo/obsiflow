import type { ReactNode } from "react";

import { KeyboardHud } from "@/components/KeyboardHud";

type BoardLayoutProps = {
  children: ReactNode;
};

export default function BoardLayout({ children }: BoardLayoutProps) {
  return (
    <div className="relative min-h-screen">
      {children}
      <KeyboardHud />
    </div>
  );
}
