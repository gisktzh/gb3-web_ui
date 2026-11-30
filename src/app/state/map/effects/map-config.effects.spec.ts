import {provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {provideMockActions} from '@ngrx/effects/testing';
import {Action} from '@ngrx/store';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {firstValueFrom, Observable, of, toArray} from 'rxjs';
import {MapService} from '../../../map/interfaces/map.service';
import {PointWithSrs} from '../../../shared/interfaces/geojson-types-with-srs.interface';
import {ZoomType} from '../../../shared/types/zoom.type';
import {MapServiceStub} from '../../../testing/map-testing/map.service.stub';
import {UrlActions} from '../../app/actions/url.actions';
import {MapConfigActions} from '../actions/map-config.actions';
import {selectReady, selectRotation} from '../reducers/map-config.reducer';
import {selectMapPageParams} from '../selectors/map-config-params.selector';
import {MapConfigEffects} from './map-config.effects';
import {provideHttpClient, withInterceptorsFromDi} from '@angular/common/http';
import {InitialMapExtentService} from '../../../map/services/initial-map-extent.service';
import {SearchActions} from '../../app/actions/search.actions';
import {MapDrawingService} from '../../../map/services/map-drawing.service';
import {MAP_SERVICE} from '../../../app.tokens';
import {MainPage} from '../../../shared/enums/main-page.enum';
import {selectQueryParams} from '../../app/selectors/router.selector';

describe('MapConfigEffects', () => {
  let actions$: Observable<Action>;
  let store: MockStore;
  let effects: MapConfigEffects;
  let mapService: MapService;
  let initialMapExtentServiceMock: InitialMapExtentService;
  let mapDrawingService: MapDrawingService;

  beforeEach(() => {
    actions$ = new Observable<Action>();
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        MapConfigEffects,
        provideMockActions(() => actions$),
        provideMockStore(),
        {provide: MAP_SERVICE, useClass: MapServiceStub},
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    });
    effects = TestBed.inject(MapConfigEffects);
    initialMapExtentServiceMock = TestBed.inject(InitialMapExtentService);
    vi.spyOn(initialMapExtentServiceMock, 'calculateInitialExtentForPaddedView').mockImplementation(vi.fn());
    mapService = TestBed.inject(MAP_SERVICE);
    store = TestBed.inject(MockStore);
    mapDrawingService = TestBed.inject(MapDrawingService);
  });

  afterEach(() => {
    store.resetSelectors();
  });

  describe('setScaleOnMap$', () => {
    it('sets the scale using the map service, no further action dispatch', () => {
      const expectedScale = 1337;
      const mapServiceSpy = vi.spyOn(mapService, 'setScale');

      const expectedAction = MapConfigActions.setScale({scale: expectedScale});
      actions$ = of(expectedAction);
      effects.setScaleOnMap$.subscribe((action) => {
        expect(mapServiceSpy).toHaveBeenCalledTimes(1);
        expect(mapServiceSpy).toHaveBeenCalledWith(expectedScale);
        expect(action).toEqual(expectedAction);
      });
    });
  });

  describe('resetExtentOnMap$', () => {
    it('resets the extent using the map service, no further action dispatch', () => {
      const mapServiceSpy = vi.spyOn(mapService, 'resetExtent');

      const expectedAction = MapConfigActions.resetExtent();
      actions$ = of(expectedAction);
      effects.resetExtentOnMap$.subscribe((action) => {
        expect(mapServiceSpy).toHaveBeenCalledTimes(1);
        expect(mapServiceSpy).toHaveBeenCalledWith();
        expect(action).toEqual(expectedAction);
      });
    });
  });

  describe('changeZoomOnMap$', () => {
    it('changes zoom using the map service, no further action dispatch', () => {
      const expectedZoomType: ZoomType = 'zoomIn';
      const mapServiceSpy = vi.spyOn(mapService, 'handleZoom');

      const expectedAction = MapConfigActions.changeZoom({zoomType: expectedZoomType});
      actions$ = of(expectedAction);
      effects.changeZoomOnMap$.subscribe((action) => {
        expect(mapServiceSpy).toHaveBeenCalledTimes(1);
        expect(mapServiceSpy).toHaveBeenCalledWith(expectedZoomType);
        expect(action).toEqual(expectedAction);
      });
    });
  });

  describe('setCenterOnMapAndDrawHighlight$', () => {
    it('sets the map center using the map service and draws point highlight, no further action dispatch', () => {
      const expectedCenter: PointWithSrs = {srs: 2056, type: 'Point', coordinates: [123, 456]};
      const mapServiceSpy = vi.spyOn(mapService, 'setMapCenter');
      const mapDrawingServiceSpy = vi.spyOn(mapDrawingService, 'drawSearchResultHighlight');

      const expectedAction = MapConfigActions.setMapCenterAndDrawHighlight({center: expectedCenter});
      actions$ = of(expectedAction);
      effects.setMapCenterAndDrawHighlight$.subscribe((action) => {
        expect(mapServiceSpy).toHaveBeenCalledTimes(1);
        expect(mapServiceSpy).toHaveBeenCalledWith(expectedCenter);
        expect(mapDrawingServiceSpy).toHaveBeenCalledTimes(1);
        expect(mapDrawingServiceSpy).toHaveBeenCalledWith(expectedCenter);
        expect(action).toEqual(expectedAction);
      });
    });
  });

  describe('updateMapPageQueryParams$', () => {
    it('dispatches UrlActions.setMapPageParams() if either the center, scale, extent or basemap is changed', () => {
      const expectedParams = {x: 123, y: 456, scale: 789, basemap: 'Dust II', initialMapIds: 'one,two', topics: null};
      store.overrideSelector(selectMapPageParams, expectedParams);

      actions$ = of(MapConfigActions.setMapExtent({x: expectedParams.x, y: expectedParams.y, scale: expectedParams.scale}));
      effects.updateMapPageQueryParams$.subscribe((action) => {
        expect(action).toEqual(UrlActions.setMapPageParams({params: expectedParams}));
      });
    });
  });

  describe('updateMapRotation$', () => {
    it('dispatches MapConfigActions.setRotation() if the rotation is changed', () => {
      const expectedRotation = 42;
      store.overrideSelector(selectRotation, expectedRotation);

      actions$ = of(MapConfigActions.handleMapRotation({rotation: expectedRotation}));
      effects.updateMapRotation$.subscribe((action) => {
        expect(action).toEqual(MapConfigActions.setRotation({rotation: expectedRotation}));
      });
    });
  });

  describe('setInitialMapConfigFromSearchParameters$', () => {
    it('dispatches MapConfigActions.setInitialMapConfig()', () => {
      actions$ = of(
        SearchActions.initializeSearchFromUrlParameters({
          basemapId: 'base',
          searchTerm: 'search',
          searchIndex: 'index',
        }),
      );
      vi.spyOn(initialMapExtentServiceMock, 'calculateInitialExtentForPaddedView').mockReturnValue({x: 1, y: 2, scale: 3});
      effects.setInitialMapConfigFromSearchParameters$.subscribe((action) => {
        expect(action).toEqual(MapConfigActions.setInitialMapConfig({basemapId: 'base', x: 1, y: 2, scale: 3}));
      });
    });
  });

  describe('drawUrlMarker$', () => {
    const setPage = UrlActions.setPage({mainPage: MainPage.Maps, isHeadlessPage: false, isSimplifiedPage: false});

    beforeEach(() => {
      store.overrideSelector(selectReady, true);
    });

    it('draws the marker if marker=circle and x and y are valid', async () => {
      const drawSpy = vi.spyOn(mapDrawingService, 'drawUrlMarker').mockImplementation(vi.fn());
      store.overrideSelector(selectQueryParams, {marker: 'circle', x: '2683000.5', y: '1248000'});
      actions$ = of(setPage);

      await firstValueFrom(effects.drawUrlMarker$.pipe(toArray()));

      expect(drawSpy).toHaveBeenCalledExactlyOnceWith({type: 'Point', srs: 2056, coordinates: [2683000.5, 1248000]});
    });

    it('waits until the map is ready before drawing', async () => {
      const drawSpy = vi.spyOn(mapDrawingService, 'drawUrlMarker').mockImplementation(vi.fn());
      store.overrideSelector(selectReady, false);
      store.overrideSelector(selectQueryParams, {marker: 'circle', x: '1', y: '2'});
      actions$ = of(setPage);

      effects.drawUrlMarker$.subscribe();
      expect(drawSpy).not.toHaveBeenCalled();

      store.overrideSelector(selectReady, true);
      store.refreshState();
      expect(drawSpy).toHaveBeenCalledExactlyOnceWith({type: 'Point', srs: 2056, coordinates: [1, 2]});
    });

    it.each([
      {name: 'marker is missing', params: {x: '1', y: '2'}},
      {name: 'marker is unknown', params: {marker: 'some-other-marker', x: '1', y: '2'}},
      {name: 'x is missing', params: {marker: 'circle', y: '2'}},
      {name: 'y is missing', params: {marker: 'circle', x: '1'}},
      {name: 'x is NaN', params: {marker: 'circle', x: 'abc', y: '2'}},
      {name: 'y is not finite', params: {marker: 'circle', x: '1', y: 'Infinity'}},
    ])('does not draw the marker if $name', async ({params}) => {
      const drawSpy = vi.spyOn(mapDrawingService, 'drawUrlMarker').mockImplementation(vi.fn());
      store.overrideSelector(selectQueryParams, params);
      actions$ = of(setPage);

      await firstValueFrom(effects.drawUrlMarker$.pipe(toArray()));

      expect(drawSpy).not.toHaveBeenCalled();
    });

    it('does not draw the marker on other pages', async () => {
      const drawSpy = vi.spyOn(mapDrawingService, 'drawUrlMarker').mockImplementation(vi.fn());
      store.overrideSelector(selectQueryParams, {marker: 'circle', x: '1', y: '2'});
      actions$ = of(UrlActions.setPage({mainPage: MainPage.Data, isHeadlessPage: false, isSimplifiedPage: false}));

      await firstValueFrom(effects.drawUrlMarker$.pipe(toArray()));

      expect(drawSpy).not.toHaveBeenCalled();
    });
  });
});
