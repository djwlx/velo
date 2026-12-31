import { Redirect, Route, Switch } from 'wouter';

import { withAuth } from '@/components/permission';
import { NotFound } from '@/components/states/not-found';

import { FollowPanel } from './components/follow-panel';
import { LocalPanel } from './components/local-panel';
import { MangaLayout } from './components/layout';
import { SearchPanel } from './components/search-panel';
import { MangaDownloadPage } from './download';
import { OnlineSeriesPage } from './online-series';
import { MangaPreviewPage } from './preview';
import { LocalSeriesPage } from './series';

const LocalMangaPage = withAuth(LocalPanel, { permission: 'admin' });
const SearchMangaPage = withAuth(SearchPanel, { permission: 'admin' });
const FollowMangaPage = withAuth(FollowPanel, { permission: 'admin' });

export function MangaRoutes() {
  return (
    <Switch>
      <Route path="/manga/series" component={LocalSeriesPage} />
      <Route path="/manga/preview" component={MangaPreviewPage} />
      <Route path="/manga/online-series" component={OnlineSeriesPage} />
      <Route path="/manga/download" component={MangaDownloadPage} />
      <Route>
        <MangaLayout>
          <Switch>
            <Route path="/manga">
              <Redirect to="/manga/local" />
            </Route>
            <Route path="/manga/local" component={LocalMangaPage} />
            <Route path="/manga/search" component={SearchMangaPage} />
            <Route path="/manga/follow" component={FollowMangaPage} />
            <Route component={NotFound} />
          </Switch>
        </MangaLayout>
      </Route>
    </Switch>
  );
}
