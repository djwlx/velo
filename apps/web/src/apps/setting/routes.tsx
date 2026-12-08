import { Route, Switch } from 'wouter';

import { NotFound } from '@/components/states/NotFound';

import { SettingLayout } from './layout';
import AccountConfig from './accounts';
import AdminDashboard from './dashboard';
import RoleManagement from './roles';
import Setting from './index';
import UserInfo from './user';
import UserManagement from './users';

export function SettingRoutes() {
  return (
    <SettingLayout>
      <Switch>
        <Route path="/setting/me" component={UserInfo} />
        <Route path="/setting/users" component={UserManagement} />
        <Route path="/setting/dashboard" component={AdminDashboard} />
        <Route path="/setting/accounts" component={AccountConfig} />
        <Route path="/setting/roles" component={RoleManagement} />
        <Route path="/setting" component={Setting} />
        <Route component={NotFound} />
      </Switch>
    </SettingLayout>
  );
}
