import { lazy, Suspense } from 'react';
import { Route, Switch } from 'wouter';
import { Layout } from './layout';
import { Loading } from './components/states/loading';
import { NotFound } from './components/states/not-found';

const Home = lazy(() =>
  import('./apps/home').then((module) => ({ default: module.Home }))
);
const AuthPage = lazy(() =>
  import('./apps/auth').then((module) => ({ default: module.AuthPage }))
);
const FileList115 = lazy(() =>
  import('./apps/115-files').then((module) => ({
    default: module.FileList115,
  }))
);
const SettingRoutes = lazy(() =>
  import('./apps/setting').then((module) => ({
    default: module.SettingRoutes,
  }))
);
const RandomVideo = lazy(() => import('./apps/random-video'));
const RandomPic = lazy(() => import('./apps/random-pic'));

function App() {
  return (
    <Layout
      hideHeaderPaths={['/login', '/register', '/random-video', '/random-pic']}
    >
      <Suspense fallback={<Loading />}>
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/login" component={AuthPage} />
          <Route path="/register" component={AuthPage} />
          <Route path="/115-files" component={FileList115} />
          <Route path="/setting/*?" component={SettingRoutes} />
          <Route path="/random-video" component={RandomVideo} />
          <Route path="/random-pic" component={RandomPic} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </Layout>
  );
}

export default App;
