import { Redirect, Route, Switch } from 'wouter';

import { NotFound } from '@/components/states/NotFound';

import { SettingLayout } from './components/layout';
import AccountConfig from './providers';
import AdminDashboard from './dashboard';
import RoleManagement from './roles';
import UserInfo from './me';
import UserManagement from './users';

export function SettingRoutes() {
  return (
    <SettingLayout>
      <Switch>
        <Route path="/setting">
          <Redirect to="/setting/me" />
        </Route>
        <Route path="/setting/me" component={UserInfo} />
        <Route path="/setting/users" component={UserManagement} />
        <Route path="/setting/dashboard" component={AdminDashboard} />
        <Route path="/setting/providers" component={AccountConfig} />
        <Route path="/setting/roles" component={RoleManagement} />
        <Route component={NotFound} />
      </Switch>
    </SettingLayout>
  );
}
