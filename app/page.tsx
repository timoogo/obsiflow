import HomePageClient from "./home/HomePageClient";
import { listWorkspaceConfigs } from "@/lib/workspaces/registry";

export default function HomePage() {
  const workspaces = listWorkspaceConfigs();
  return <HomePageClient workspaces={workspaces} />;
}
