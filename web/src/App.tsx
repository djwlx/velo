import { Route, Switch } from 'wouter';
import { Layout } from './layout';
import { NotFound } from './components/states/not-found';
import { AuthPage } from './apps/auth';
import { Home } from './apps/home';
import { FileList115 } from './apps/115-files';
import { SettingRoutes } from './apps/setting';
import RandomVideo from './apps/random-video';
import RandomPic from './apps/random-pic';
import ExternalGalleryPage from './apps/external-gallery';
import SystemLogsPage from './apps/system-logs';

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
        <Route path="/external-gallery" component={ExternalGalleryPage} />
        <Route path="/system-logs" component={SystemLogsPage} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

export default App;
