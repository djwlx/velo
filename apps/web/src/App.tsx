import { Route, Switch } from 'wouter';
import { Layout } from './layout';
import { NotFound } from './components/states/NotFound';
import { AuthPage } from './apps/auth';
import { Home } from './apps/home';
import FileList115 from './apps/115-files';
import VideoPage from './apps/video';
import { SettingRoutes } from './apps/setting/routes';
import RandomVideo from './apps/random-video';
import RandomPic from './apps/random-pic';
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
        <Route path="/video" component={VideoPage} />
        <Route path="/setting/*?" component={SettingRoutes} />
        <Route path="/random-video" component={RandomVideo} />
        <Route path="/random-pic" component={RandomPic} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

export default App;
