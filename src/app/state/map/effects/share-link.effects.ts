import {Injectable, inject} from '@angular/core';
import {Actions, createEffect, ofType} from '@ngrx/effects';
import {concatLatestFrom} from '@ngrx/operators';
import {combineLatestWith, filter, of, switchMap, take, tap} from 'rxjs';
import {catchError, map} from 'rxjs';
import {ShareLinkActions} from '../actions/share-link.actions';
import {Gb3ShareLinkService} from '../../../shared/services/apis/gb3/gb3-share-link.service';
import {createSelector, Store} from '@ngrx/store';
import {LayerCatalogActions} from '../actions/layer-catalog.actions';
import {ActiveMapItemActions} from '../actions/active-map-item.actions';
import {MapConfigActions} from '../actions/map-config.actions';
import {
  ShareLinkCouldNotBeLoaded,
  ShareLinkCouldNotBeValidated,
  ShareLinkItemCouldNotBeCreated,
} from '../../../shared/errors/share-link.errors';
import {selectLoadedLayerCatalogueAndShareItem} from '../selectors/loaded-layer-catalogue-and-share-item.selector';
import {selectItems} from '../selectors/active-map-items.selector';
import {DrawingActions} from '../actions/drawing.actions';
import {selectDrawings} from '../reducers/drawing.reducer';
import {selectIsAuthenticated, selectIsAuthenticationInitialized} from '../../auth/reducers/auth-status.reducer';
import {SessionStorageService} from 'src/app/shared/services/session-storage.service';
import {RouteParamConstants} from 'src/app/shared/constants/route-param.constants';

const selectRestorationContents = createSelector(selectItems, selectDrawings, (activeMapItems, drawings) => ({
  activeMapItems,
  drawings,
}));

/**
 * This class contains a bunch of effects. Most of them are straightforward: do something asynchronous and return a new action afterward or
 * go to an error state.
 *
 * Initialize application based on a given ID
 * However, there is the whole `initializeApplication` and `validation` part where this application gets initialized based on a
 * previously shared link ID. The whole section is basically a big state machine. In the README.md is a more detailed explanation of the
 * basic logic flow (see 'Application Initialization based on share link')
 */
@Injectable()
export class ShareLinkEffects {
  private readonly actions$ = inject(Actions);
  private readonly shareLinkService = inject(Gb3ShareLinkService);
  private readonly store = inject(Store);
  private readonly sessionStorageService = inject(SessionStorageService);

  public loadShareLinkItem$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.loadItem),
      switchMap((value) =>
        this.shareLinkService.loadShareLink(value.id).pipe(
          map((item) => ShareLinkActions.setItem({item})),
          catchError((error: unknown) => of(ShareLinkActions.setLoadingError({error}))),
        ),
      ),
    );
  });

  public throwLoadingError$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(ShareLinkActions.setLoadingError),
        tap(({error}) => {
          throw new ShareLinkCouldNotBeLoaded(error);
        }),
      );
    },
    {dispatch: false},
  );

  public createShareLinkRequest$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.createItem),
      switchMap((value) =>
        this.shareLinkService.createShareLink(value.item).pipe(
          map((id) => {
            return ShareLinkActions.setItemId({id});
          }),
          catchError((error: unknown) => of(ShareLinkActions.setCreationError({error}))),
        ),
      ),
    );
  });

  public throwCreationError$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(ShareLinkActions.setCreationError),
        tap(({error}) => {
          throw new ShareLinkItemCouldNotBeCreated(error);
        }),
      );
    },
    {dispatch: false},
  );

  public waitForAuthenticationStatusToBeLoaded$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.initializeApplicationBasedOnId),
      // we use `combineLatestWith` here to wait for the authentication service to finish its initialization (and change to `true`)
      combineLatestWith(
        this.store.select(selectIsAuthenticationInitialized).pipe(
          filter((isAuthenticationInitialized) => isAuthenticationInitialized === true),
          take(1),
        ),
      ),
      map(([{id}, _]) => {
        return ShareLinkActions.completedAuthenticationInitialization({id});
      }),
    );
  });

  public initializeApplicationByLoadingShareLinkItem$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.completedAuthenticationInitialization),
      map((value) => {
        return ShareLinkActions.loadItem({id: value.id});
      }),
    );
  });

  public initializeApplicationByLoadingTopics$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.completedAuthenticationInitialization),
      map(() => {
        return LayerCatalogActions.loadLayerCatalog();
      }),
    );
  });

  public initializeApplicationByVerifyingSharedItem$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.completedAuthenticationInitialization),
      switchMap(() =>
        this.store.select(selectLoadedLayerCatalogueAndShareItem).pipe(
          filter((value) => value !== undefined),
          take(1),
          map((value) => ShareLinkActions.validateItem({item: value.shareLinkItem})),
        ),
      ),
    );
  });

  public validateShareLinkItem$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.validateItem),
      switchMap(async ({item}) => await this.shareLinkService.createMapRestoreItem(item)),
      map((mapRestoreItem) => ShareLinkActions.completeValidation({mapRestoreItem})),
      catchError((error: unknown) => of(ShareLinkActions.setValidationError({error}))),
    );
  });

  public handleValidationError$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.setValidationError),
      map(({error}) => {
        return ShareLinkActions.setInitializationError({error});
      }),
    );
  });

  public throwInitializationError$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(ShareLinkActions.setInitializationError),
        concatLatestFrom(() => this.store.select(selectIsAuthenticated)),
        tap(([{error}, isAuthenticated]) => {
          throw new ShareLinkCouldNotBeValidated(isAuthenticated, error);
        }),
      );
    },
    {dispatch: false},
  );

  public setMapConfigAfterValidation$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.completeValidation),
      map(({mapRestoreItem}) => {
        const overwrittenParams = {
          x: this.sessionStorageService.get(RouteParamConstants.SHARE_LINK_OVERWRITTEN_X_SESSION_STORAGE_KEY),
          y: this.sessionStorageService.get(RouteParamConstants.SHARE_LINK_OVERWRITTEN_Y_SESSION_STORAGE_KEY),
          scale: this.sessionStorageService.get(RouteParamConstants.SHARE_LINK_OVERWRITTEN_SCALE_SESSION_STORAGE_KEY),
          basemapId: this.sessionStorageService.get(RouteParamConstants.SHARE_LINK_OVERWRITTEN_BASEMAP_SESSION_STORAGE_KEY),
        };

        this.sessionStorageService.remove(RouteParamConstants.SHARE_LINK_OVERWRITTEN_X_SESSION_STORAGE_KEY);
        this.sessionStorageService.remove(RouteParamConstants.SHARE_LINK_OVERWRITTEN_Y_SESSION_STORAGE_KEY);
        this.sessionStorageService.remove(RouteParamConstants.SHARE_LINK_OVERWRITTEN_SCALE_SESSION_STORAGE_KEY);
        this.sessionStorageService.remove(RouteParamConstants.SHARE_LINK_OVERWRITTEN_BASEMAP_SESSION_STORAGE_KEY);

        return MapConfigActions.setInitialMapConfig({
          x: overwrittenParams.x ? Number(overwrittenParams.x) : mapRestoreItem.x,
          y: overwrittenParams.y ? Number(overwrittenParams.y) : mapRestoreItem.y,
          scale: overwrittenParams.scale ? Number(overwrittenParams.scale) : mapRestoreItem.scale,
          basemapId: overwrittenParams.basemapId ?? mapRestoreItem.basemapId,
        });
      }),
    );
  });

  public setActiveMapItemsAfterValidation$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.completeValidation),
      map(({mapRestoreItem}) => {
        return ActiveMapItemActions.addInitialMapItems({initialMapItems: mapRestoreItem.activeMapItems});
      }),
    );
  });

  public setInitialDrawingsAfterValidation$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.completeValidation),
      map(({mapRestoreItem}) => {
        return DrawingActions.addDrawings({drawings: mapRestoreItem.drawings});
      }),
    );
  });

  public completeInitialization$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ShareLinkActions.completeValidation),
      switchMap(({mapRestoreItem}) =>
        this.store.select(selectRestorationContents).pipe(
          // Wait for this restoration's items and drawings without completing the effect itself.
          filter(
            ({activeMapItems, drawings}) =>
              mapRestoreItem.activeMapItems.length === activeMapItems.length && mapRestoreItem.drawings.length === drawings.length,
          ),
          take(1),
          map(() => ShareLinkActions.completeApplicationInitialization()),
        ),
      ),
    );
  });
}
