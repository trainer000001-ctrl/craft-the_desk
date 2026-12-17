import { CraftThemeProvider } from '@craft/design-tokens';
import { DesignLab } from '@craft/ui';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AppSidebar } from './components/shell/AppSidebar';
import { CommandBar } from './components/shell/CommandBar';
import { InspectorPanel } from './components/shell/InspectorPanel';
import { UniversalCapture } from './components/capture/UniversalCapture';
import { AuthModal } from './components/modals/AuthModal';
import {
  ErrorBanner,
  LoadingSkeleton,
  Modal,
  OfflineBanner,
  ToastStack,
} from '@craft/ui';
import { DeskScreen } from './components/screens/DeskScreen';
import { InboxScreen } from './components/screens/InboxScreen';
import { KnowledgeScreen } from './components/screens/KnowledgeScreen';
import { KnowledgeDetailScreen } from './components/screens/KnowledgeDetailScreen';
import { GraphScreen } from './components/screens/GraphScreen';
import { ProjectsScreen } from './components/screens/ProjectsScreen';
import { SourcesScreen } from './components/screens/SourcesScreen';
import { AgentsScreen } from './components/screens/AgentsScreen';
import { ActivityScreen } from './components/screens/ActivityScreen';
import { CollectionsScreen } from './components/screens/CollectionsScreen';

function CraftWorkspaceShell() {
  const {
    activeWorkspace,
    isHydrated,
    section,
    isOnline,
    lastError,
    clearError,
    captureModalOpen,
    setCaptureModalOpen,
    toasts,
    dismissToast,
    navigate,
  } = useWorkspace();

  const renderMainScreen = () => {
    if (!isHydrated && activeWorkspace.knowledge.length === 0 && section !== 'design' && section !== 'collections') {
      return (
        <div className="space-y-4 py-4">
          <p className="font-mono text-xs text-[var(--craft-text-muted)]">
            Hydrating workspace from CRAFT MikroORM database...
          </p>
          <LoadingSkeleton rows={6} />
        </div>
      );
    }

    switch (section) {
      case 'desk':
        return <DeskScreen />;
      case 'inbox':
        return <InboxScreen />;
      case 'knowledge':
        return <KnowledgeScreen />;
      case 'knowledge_detail':
        return <KnowledgeDetailScreen />;
      case 'projects':
        return <ProjectsScreen />;
      case 'graph':
        return <GraphScreen />;
      case 'sources':
        return <SourcesScreen />;
      case 'agents':
        return <AgentsScreen />;
      case 'activity':
        return <ActivityScreen />;
      case 'collections':
        return <CollectionsScreen />;
      case 'design':
        return <DesignLab embedded />;
      default:
        return <DeskScreen />;
    }
  };

  return (
    <div className="craft-grain min-h-screen flex bg-[var(--craft-bg)] text-[var(--craft-text)]">
      {/* Persistent Instrument-Panel Sidebar (01 Desk .. 09 Collections .. 10 Design) */}
      <AppSidebar />

      {/* Main Column: Command Bar + Canvas + Optional Inspector */}
      <div className="flex-1 flex flex-col min-w-0">
        <CommandBar />
        {!isOnline && <OfflineBanner />}

        <div className="flex-1 flex min-h-0">
          <main
            id="craft-main-canvas"
            className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-6 pb-20 lg:pb-8 overflow-y-auto"
          >
            <div className="mx-auto max-w-[1460px] space-y-5">
              {lastError && <ErrorBanner message={lastError} onDismiss={clearError} />}
              {renderMainScreen()}
            </div>
          </main>

          <InspectorPanel />
        </div>
      </div>

      {/* Quick Capture Modal (Cmd/Ctrl + N) */}
      <Modal
        open={captureModalOpen}
        title="Quick Capture"
        subtitle="Capture a note, paste a link, or drop a file directly into your CRAFT Inbox."
        onClose={() => setCaptureModalOpen(false)}
      >
        <UniversalCapture
          compact
          hideInboxLink
          onCaptured={(id) => {
            setCaptureModalOpen(false);
            navigate('inbox', { inboxId: id });
          }}
        />
      </Modal>

      {/* Local MikroORM Account / Claim Owner Modal */}
      <AuthModal />

      {/* Reversible Action Toast Stack */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <CraftThemeProvider>
      <WorkspaceProvider>
        <CraftWorkspaceShell />
      </WorkspaceProvider>
    </CraftThemeProvider>
  );
}
