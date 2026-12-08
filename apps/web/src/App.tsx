import { motion } from 'motion/react';
import { Route, Switch } from 'wouter';
import { useLocation } from 'wouter';
import { Layout } from './layout';
import { NotFound } from './components/states/NotFound';
import { AuthPage } from './apps/auth';
import { Home } from './apps/home';
import FileList from './apps/files';
import FileListLocal from './apps/files/local';
import FileList115 from './apps/files/115';
import VideoPage from './apps/video';
import Setting from './apps/setting';
import RoleManagement from './apps/setting/roles';
import AccountConfig from './apps/setting/accounts';
import AdminDashboard from './apps/setting/dashboard';
import RandomVideo from './apps/random-video';
import RandomPic from './apps/random-pic';
import UserInfo from './apps/setting/user';
import UserManagement from './apps/setting/users';


function App() {
  const [location] = useLocation();

  if (location === '/random-video' || location === '/random-pic') {
    const FullscreenApp =
      location === '/random-video' ? RandomVideo : RandomPic;
    return <FullscreenApp />;
  }

  return (
    <Layout hideHeaderPaths={['/login', '/register','/random-video','/random-pic']}>
      <motion.div
        key={location}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
      >
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/login" component={AuthPage} />
          <Route path="/register" component={AuthPage} />
          <Route path="/files" component={FileList} />
          <Route path="/files/local" component={FileListLocal} />
          <Route path="/files/115" component={FileList115} />
          <Route path="/video" component={VideoPage} />
          <Route path="/setting/users" component={UserManagement} />
          <Route path="/setting/dashboard" component={AdminDashboard} />
          <Route path="/setting/accounts" component={AccountConfig} />
          <Route path="/setting/roles" component={RoleManagement} />
          <Route path="/setting/me" component={UserInfo} />
          <Route path="/setting" component={Setting} />
          <Route path="/random-video" component={RandomVideo} />
          <Route path="/random-pic" component={RandomPic} />
          <Route component={NotFound} />
        </Switch>
      </motion.div>
    </Layout>
  );
}

export default App;
