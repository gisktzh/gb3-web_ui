import {Injectable, inject} from '@angular/core';
import {Actions, createEffect, ofType} from '@ngrx/effects';
import {concatLatestFrom} from '@ngrx/operators';
import {distinctUntilChanged, filter, switchMap, take, tap} from 'rxjs';
import {MapConfigActions} from '../actions/map-config.actions';
import {MapService} from '../../../map/interfaces/map.service';
import {selectMapPageParams} from '../selectors/map-config-params.selector';
import {map} from 'rxjs';
import {UrlActions} from '../../app/actions/url.actions';
import {Store} from '@ngrx/store';
import {SearchActions} from '../../app/actions/search.actions';
import {InitialMapExtentService} from '../../../map/services/initial-map-extent.service';
import {MapDrawingService} from '../../../map/services/map-drawing.service';
import {MAP_SERVICE} from '../../../app.tokens';
import {MainPage} from '../../../shared/enums/main-page.enum';
import {MapConstants} from '../../../shared/constants/map.constants';
import {UrlUtils} from '../../../shared/utils/url.utils';
import {PointWithSrs} from '../../../shared/interfaces/geojson-types-with-srs.interface';
import {selectQueryParams} from '../../app/selectors/router.selector';
import {selectReady} from '../reducers/map-config.reducer';

@Injectable()
export class MapConfigEffects {
  private readonly actions$ = inject(Actions);
  private readonly mapService = inject<MapService>(MAP_SERVICE);
  private readonly store = inject(Store);
  private readonly initialMapExtentService = inject(InitialMapExtentService);
  private readonly mapDrawingService = inject(MapDrawingService);

  public setScaleOnMap$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(MapConfigActions.setScale),
        tap(({scale}) => this.mapService.setScale(scale)),
      );
    },
    {dispatch: false},
  );

  public resetExtentOnMap$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(MapConfigActions.resetExtent),
        tap(() => {
          this.mapService.resetExtent();
        }),
      );
    },
    {dispatch: false},
  );

  public changeZoomOnMap$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(MapConfigActions.changeZoom),
        tap(({zoomType}) => {
          this.mapService.handleZoom(zoomType);
        }),
      );
    },
    {dispatch: false},
  );

  public setMapCenterAndDrawHighlight$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(MapConfigActions.setMapCenterAndDrawHighlight),
        tap(({center}) => {
          this.mapService.setMapCenter(center);
          this.mapDrawingService.drawSearchResultHighlight(center);
        }),
      );
    },
    {dispatch: false},
  );

  public updateMapPageQueryParams$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(
        MapConfigActions.setMapCenterAndDrawHighlight,
        MapConfigActions.setScale,
        MapConfigActions.setBasemap,
        MapConfigActions.setMapExtent,
      ),
      concatLatestFrom(() => this.store.select(selectMapPageParams)),
      map(([_, params]) => UrlActions.setMapPageParams({params})),
    );
  });

  public updateMapRotation$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(MapConfigActions.handleMapRotation),
      map((rotation) => MapConfigActions.setRotation(rotation)),
    );
  });

  public setInitialMapConfigFromSearchParameters$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(SearchActions.initializeSearchFromUrlParameters),
      map(({basemapId}) => {
        const {x, y, scale} = this.initialMapExtentService.calculateInitialExtentForPaddedView();
        return MapConfigActions.setInitialMapConfig({basemapId, x, y, scale});
      }),
    );
  });

  /**
   * Draws a red circle at the map center if the URL contains `marker=circle` together with explicit and valid `x` and `y` values.
   */
  public drawUrlMarker$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(UrlActions.setPage),
        map((action) => action.mainPage),
        distinctUntilChanged(),
        filter((mainPage) => mainPage === MainPage.Maps),
        concatLatestFrom(() => this.store.select(selectQueryParams)),
        map(([, params]) => UrlUtils.extractUrlParamsForMapInitialization(params)),
        map(({x, y, marker}): PointWithSrs | undefined => {
          const xCoordinate = UrlUtils.parseCoordinateParam(x);
          const yCoordinate = UrlUtils.parseCoordinateParam(y);
          if (marker !== 'circle' || xCoordinate === undefined || yCoordinate === undefined) {
            return undefined;
          }
          return {type: 'Point', srs: MapConstants.DEFAULT_SRS, coordinates: [xCoordinate, yCoordinate]};
        }),
        filter((point): point is PointWithSrs => point !== undefined),
        switchMap((point) =>
          this.store.select(selectReady).pipe(
            filter((isMapReady) => isMapReady),
            take(1),
            tap(() => this.mapDrawingService.drawUrlMarker(point)),
          ),
        ),
      );
    },
    {dispatch: false},
  );
}
