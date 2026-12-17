import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { PrefsProvider } from '@/lib/prefs';
import { AppShell } from '@/components/app-shell';
import NotFound from '@/pages/not-found';
import Home from '@/pages/home';
import { FeaturesPage, SolutionsPage, AboutPage, SecurityPage } from '@/pages/marketing';
import { LoginPage, RegisterPage, ResetPasswordPage, ContactPage } from '@/pages/auth';
import Dashboard from '@/pages/dashboard';
import WorkspacesPage from '@/pages/workspaces';
import WorkspaceHub from '@/pages/workspace-hub';
import FileStudio from '@/pages/file-studio';
import AnalystPage from '@/pages/analyst';
import ChartsPage from '@/pages/charts';
import ReportsPage from '@/pages/reports';
import SettingsPage from '@/pages/settings';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: false } } });

function Router() {
  const [loc] = useLocation();
  const routes = (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/features" component={FeaturesPage} />
        <Route path="/solutions" component={SolutionsPage} />
        <Route path="/about" component={AboutPage} />
        <Route path="/security" component={SecurityPage} />
        <Route path="/contact" component={ContactPage} />
        <Route path="/login" component={LoginPage} />
        <Route path="/register" component={RegisterPage} />
        <Route path="/reset-password" component={ResetPasswordPage} />
        <Route path="/app" component={Dashboard} />
        <Route path="/app/workspaces" component={WorkspacesPage} />
        <Route path="/app/workspaces/:workspaceId" component={WorkspaceHub} />
        <Route path="/app/files/:fileId" component={FileStudio} />
        <Route path="/app/analyst" component={AnalystPage} />
        <Route path="/app/charts" component={ChartsPage} />
        <Route path="/app/reports" component={ReportsPage} />
        <Route path="/app/settings" component={SettingsPage} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
  return loc === '/app' || loc.startsWith('/app/') ? <AppShell>{routes}</AppShell> : routes;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PrefsProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </PrefsProvider>
    </QueryClientProvider>
  );
}

export default App;
