import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { ThemeProvider } from './context/ThemeContext';
import { TrackerProvider, useTracker } from './context/TrackerContext';
import { AddTreePage } from './pages/AddTreePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ReportsPage } from './pages/ReportsPage';
import { SchedulePage } from './pages/SchedulePage';
import { TreeDetailsPage } from './pages/TreeDetailsPage';
import { TreesPage } from './pages/TreesPage';

function AppRouter() {
  const { route } = useTracker();

  switch (route.name) {
    case 'trees':
      return <TreesPage preset={route.preset} />;
    case 'add-tree':
      return <AddTreePage />;
    case 'tree-details':
      return <TreeDetailsPage key={route.treeId} treeId={route.treeId} />;
    case 'schedule':
      return <SchedulePage preset={route.preset} />;
    case 'reports':
      return <ReportsPage />;
    case 'leaderboard':
      return <LeaderboardPage />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <TrackerProvider>
          <Layout>
            <AppRouter />
          </Layout>
        </TrackerProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
