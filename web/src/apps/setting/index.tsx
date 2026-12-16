import { lazy } from 'react';
import { Redirect, Route, Switch } from 'wouter';

import { NotFound } from '@/components/states/not-found';

import { SettingLayout } from './components/layout';

const Providers = lazy(() => import('./providers'));
const AdminDashboard = lazy(() => import('./dashboard'));
const RoleManagement = lazy(() => import('./roles'));
const UserInfo = lazy(() => import('./me'));
const UserManagement = lazy(() => import('./users'));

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
        <Route path="/setting/providers" component={Providers} />
        <Route path="/setting/roles" component={RoleManagement} />
        <Route component={NotFound} />
      </Switch>
    </SettingLayout>
  );
}
