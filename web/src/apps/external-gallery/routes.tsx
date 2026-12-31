import { Redirect, Route, Switch } from 'wouter';

import { NotFound } from '@/components/states/not-found';

import ExternalGalleryAlbumPage from './album';
import { ExternalGalleryLayout } from './components/layout';
import GalleryFavoritesPage from './favorites';
import GalleryFoldersPage from './folders';
import GalleryImagesPage from './images';

export function ExternalGalleryRoutes() {
  return (
    <Switch>
      <Route
        path="/external-gallery/album"
        component={ExternalGalleryAlbumPage}
      />
      <Route>
        <ExternalGalleryLayout>
          <Switch>
            <Route path="/external-gallery">
              <Redirect to="/external-gallery/images" />
            </Route>
            <Route
              path="/external-gallery/images"
              component={GalleryImagesPage}
            />
            <Route
              path="/external-gallery/folders"
              component={GalleryFoldersPage}
            />
            <Route
              path="/external-gallery/favorites"
              component={GalleryFavoritesPage}
            />
            <Route component={NotFound} />
          </Switch>
        </ExternalGalleryLayout>
      </Route>
    </Switch>
  );
}
