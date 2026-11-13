"use client";

import { type ReactNode, useEffect } from "react";
import { SidebarProvider } from "@multica/ui/components/ui/sidebar";
import { useWorkspaceId } from "@multica/core/hooks";
import { useCurrentMember } from "@multica/core/permissions";
import { useCurrentWorkspace, paths } from "@multica/core/paths";
import { ModalRegistry } from "../modals/registry";
import { useNavigation } from "../navigation";
import { SourceBackfillModal } from "../onboarding";
import { AppRail } from "./app-rail";
import { AppShellProvider } from "./app-shell-context";
import { CompactNavSheet } from "./compact-nav-sheet";
import { DashboardGuard } from "./dashboard-guard";
import { NavigationProgress } from "./navigation-progress";
import { ShellRouteDataPrefetch } from "./route-data-prefetch";
import { SpacePanel } from "./space-panel";
import { WorkspacePresencePrefetch } from "./workspace-presence-prefetch";
import { GlobalShortcuts } from "./global-shortcuts";

interface DashboardLayoutProps {
  children: ReactNode;
  /** Rendered inside the content column (e.g. ChatWindow, ChatFab — absolute-positioned overlays) */
  extra?: ReactNode;
  /** Loading indicator */
  loadingIndicator?: ReactNode;
}

/**
 * The content card: the space panel and the page share one surface on the
 * app shell, split by a single hairline. Below `md` the card is the whole
 * window. Desktop builds the same card in its own layout, under the tab bar.
 */
export function AppShellCard({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-w-0 flex-1 flex-row overflow-hidden bg-page-canvas md:my-2 md:mr-2 md:rounded-xl md:shadow-[var(--surface-shadow)] md:ring-1 md:ring-surface-border">
      <SpacePanel />
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
    </main>
  );
}

export function DashboardLayout({
  children,
  extra,
  loadingIndicator,
}: DashboardLayoutProps) {
  return (
    <DashboardGuard
      loadingFallback={
        <div className="flex h-svh items-center justify-center">
          {loadingIndicator}
        </div>
      }
    >
      <DashboardShell extra={extra}>{children}</DashboardShell>
    </DashboardGuard>
  );
}

function DashboardShell({
  children,
  extra,
}: {
  children: ReactNode;
  extra?: ReactNode;
}) {
  const wsId = useWorkspaceId();
  const { role } = useCurrentMember(wsId);

  // The terminal-only role gets the terminal full-bleed and nothing else — no
  // sidebar, no chrome, no other page mounts (so their queries never fire and
  // hit the deny-by-default 403). Web-only: desktop uses its own layout.
  if (role === "terminal") {
    return <TerminalOnlyShell>{children}</TerminalOnlyShell>;
  }

  return (
    <SidebarProvider className="h-svh bg-app-shell [--sidebar-wrapper-fill:var(--app-shell)]">
      <AppShellProvider>
        <ShellRouteDataPrefetch>
          <GlobalShortcuts />
          <WorkspacePresencePrefetch />
          <AppRail className="hidden md:flex" />
          <CompactNavSheet />
          <AppShellCard>
            <NavigationProgress />
            {children}
            <ModalRegistry />
            <SourceBackfillModal />
            {extra}
          </AppShellCard>
        </ShellRouteDataPrefetch>
      </AppShellProvider>
    </SidebarProvider>
  );
}

// Locks the terminal-only role onto the terminal route. Any other path is
// replaced with the terminal path, and nothing is rendered until we're there,
// so a non-terminal page never mounts its (forbidden) data queries.
function TerminalOnlyShell({ children }: { children: ReactNode }) {
  const navigation = useNavigation();
  const workspace = useCurrentWorkspace();
  const terminalPath = workspace
    ? paths.workspace(workspace.slug).terminal()
    : null;
  const onTerminal =
    terminalPath !== null && navigation.pathname === terminalPath;

  useEffect(() => {
    if (terminalPath && !onTerminal) navigation.replace(terminalPath);
  }, [terminalPath, onTerminal, navigation]);

  if (!onTerminal) return null;

  return <div className="h-svh w-full overflow-hidden bg-black">{children}</div>;
}
