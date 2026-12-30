import { Route, Switch } from 'wouter';
import { Layout } from './layout';
import { NotFound } from './components/states/not-found';
import { AuthPage } from './apps/auth';
import { Home } from './apps/home';
import { FileList115 } from './apps/115-files';
import { SettingRoutes } from './apps/setting';
import RandomVideo from './apps/random-video';
import RandomPic from './apps/random-pic';
import { ExternalGalleryRoutes } from './apps/external-gallery/routes';
import MangaSearchPage from './apps/manga-search';
import SystemLogsPage from './apps/system-logs';
import TasksPage from './apps/tasks';

function App() {
  return (
    <Layout
      hideHeaderPaths={['/login', '/register', '/random-video', '/random-pic']}
    >
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/login" component={AuthPage} />
        <Route path="/register" component={AuthPage} />
        <Route path="/115-files" component={FileList115} />
        <Route path="/setting/*?" component={SettingRoutes} />
        <Route path="/random-video" component={RandomVideo} />
        <Route path="/random-pic" component={RandomPic} />
        <Route path="/external-gallery/*?" component={ExternalGalleryRoutes} />
        <Route path="/manga" component={MangaSearchPage} />
        <Route path="/system-logs" component={SystemLogsPage} />
        <Route path="/tasks" component={TasksPage} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

export default App;
