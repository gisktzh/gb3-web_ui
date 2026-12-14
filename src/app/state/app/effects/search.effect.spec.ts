import {provideMockActions} from '@ngrx/effects/testing';
import {TestBed} from '@angular/core/testing';
import {EMPTY, firstValueFrom, Observable, of, Subject, throwError, toArray} from 'rxjs';
import {Action} from '@ngrx/store';
import {provideHttpClientTesting} from '@angular/common/http/testing';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {MapServiceStub} from '../../../testing/map-testing/map.service.stub';
import {SearchEffects} from './search.effects';
import {SearchActions} from '../actions/search.actions';
import {GeometryWithSrsSearchApiResultMatch} from '../../../shared/services/apis/search/interfaces/search-api-result-match.interface';
import {MapDrawingService} from '../../../map/services/map-drawing.service';
import {MapUiActions} from '../../map/actions/map-ui.actions';
import {selectUrlState} from '../reducers/url.reducer';
import {MainPage} from '../../../shared/enums/main-page.enum';
import {provideHttpClient, withInterceptorsFromDi} from '@angular/common/http';
import {selectReady} from '../../map/reducers/map-config.reducer';
import {SearchIndex} from '../../../shared/services/apis/search/interfaces/search-index.interface';
import {SearchService} from '../../../shared/services/apis/search/services/search.service';
import {GeometryWithSrs} from '../../../shared/interfaces/geojson-types-with-srs.interface';
import {
  InvalidSearchParameters,
  NoSearchResultsFoundForParameters,
  SearchResultsCouldNotBeLoaded,
} from '../../../shared/errors/search.errors';
import {catchError} from 'rxjs';
import {selectIsAuthenticated} from '../../auth/reducers/auth-status.reducer';
import {MAP_SERVICE} from '../../../app.tokens';
import {MapSearchEffects} from '../../map/effects/map-search.effects';
import {selectAvailableSpecialSearchIndexes} from '../../map/selectors/available-search-index.selector';
import {selectTerm} from '../reducers/search.reducer';
import {searchConfig} from '../../../shared/configs/search.config';
import {ConfigService} from '../../../shared/services/config.service';
import {UrlActions} from '../actions/url.actions';
import {selectQueryParams} from '../selectors/router.selector';
import {selectMapPageParams} from '../../map/selectors/map-config-params.selector';
import {ActiveMapItemActions} from '../../map/actions/active-map-item.actions';

describe('SearchEffects', () => {
  let actions$: Observable<Action>;
  let store: MockStore;
  let effects: SearchEffects;
  let mapEffects: MapSearchEffects;
  let searchService: SearchService;

  beforeEach(() => {
    actions$ = new Observable<Action>();

    TestBed.configureTestingModule({
      imports: [],
      providers: [
        SearchEffects,
        MapSearchEffects,
        MapDrawingService,
        provideMockActions(() => actions$),
        provideMockStore(),
        {provide: MAP_SERVICE, useClass: MapServiceStub},
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    });
    effects = TestBed.inject(SearchEffects);
    mapEffects = TestBed.inject(MapSearchEffects);
    store = TestBed.inject(MockStore);
    searchService = TestBed.inject(SearchService);
  });

  afterEach(() => {
    store.resetSelectors();
  });

  describe('searchResultsFromSearchApi$', () => {
    it('uses the new search indexes when the same term is searched on a different page', () => {
      store.overrideSelector(selectTerm, 'hanglagen');
      store.overrideSelector(selectAvailableSpecialSearchIndexes, []);
      const searchIndexes = vi.spyOn(searchService, 'searchIndexes').mockReturnValue(of([]));
      const configService = TestBed.inject(ConfigService);
      const searchActions = new Subject<Action>();
      actions$ = searchActions;

      const subscription = effects.searchResultsFromSearchApi$.subscribe();
      searchActions.next(SearchActions.searchForTerm({term: 'hanglagen', options: searchConfig.mapPage.searchOptions}));
      searchActions.next(SearchActions.searchForTerm({term: 'hanglagen', options: searchConfig.dataCatalogPage.searchOptions}));

      expect(searchIndexes).toHaveBeenCalledTimes(2);
      expect(searchIndexes).toHaveBeenLastCalledWith(
        'hanglagen',
        configService.filterSearchIndexes(searchConfig.dataCatalogPage.searchOptions.searchIndexTypes),
      );
      subscription.unsubscribe();
    });

    it('ignores duplicate terms with equivalent search options', () => {
      store.overrideSelector(selectTerm, 'hanglagen');
      store.overrideSelector(selectAvailableSpecialSearchIndexes, []);
      const searchIndexes = vi.spyOn(searchService, 'searchIndexes').mockReturnValue(of([]));
      const options = searchConfig.dataCatalogPage.searchOptions;
      const searchActions = new Subject<Action>();
      actions$ = searchActions;

      const subscription = effects.searchResultsFromSearchApi$.subscribe();
      searchActions.next(SearchActions.searchForTerm({term: 'hanglagen', options}));
      searchActions.next(
        SearchActions.searchForTerm({term: ' hanglagen ', options: {...options, searchIndexTypes: [...options.searchIndexTypes]}}),
      );

      expect(searchIndexes).toHaveBeenCalledOnce();
      subscription.unsubscribe();
    });

    it('searches the same term again after clearing it and cancels an outstanding request', () => {
      const term = store.overrideSelector(selectTerm, 'hanglagen');
      store.overrideSelector(selectAvailableSpecialSearchIndexes, []);
      const pendingResults = new Subject<GeometryWithSrsSearchApiResultMatch[]>();
      const searchIndexes = vi.spyOn(searchService, 'searchIndexes').mockReturnValue(pendingResults);
      const searchActions = new Subject<Action>();
      actions$ = searchActions;
      const results: Action[] = [];
      const subscription = effects.searchResultsFromSearchApi$.subscribe((action) => results.push(action));
      const action = SearchActions.searchForTerm({term: 'hanglagen', options: searchConfig.dataCatalogPage.searchOptions});
      searchActions.next(action);

      searchIndexes.mockReturnValue(of([]));
      term.setResult('');
      store.refreshState();
      pendingResults.next([
        {indexType: 'places', displayString: 'Late result', score: 1, geometry: {type: 'Point', srs: 2056, coordinates: [1, 2]}},
      ]);
      expect(results).toEqual([SearchActions.setSearchApiResults({results: []})]);

      term.setResult('hanglagen');
      store.refreshState();
      searchActions.next(action);
      expect(searchIndexes).toHaveBeenLastCalledWith('hanglagen', expect.any(Array));
      expect(searchIndexes).toHaveBeenCalledTimes(3);
      subscription.unsubscribe();
    });
  });

  describe('throwSearchApiError$', () => {
    it('throws a SearchResultsCouldNotBeLoaded error', () => {
      store.overrideSelector(selectIsAuthenticated, true);
      const originalError = new Error('error');
      actions$ = of(SearchActions.setSearchApiError({error: originalError}));
      effects.throwSearchApiError$
        .pipe(
          catchError((error: unknown) => {
            const expectedError = new SearchResultsCouldNotBeLoaded(true, originalError);
            expect(error).toEqual(expectedError);
            return EMPTY;
          }),
        )
        .subscribe();
    });
  });

  describe('zoomToAndHighlightSelectedSearchResult$', () => {
    it('calls mapService.zoomToExtent and MapDrawingSerivce.drawSearchResultHighlight', () => {
      const mapService = TestBed.inject(MAP_SERVICE);
      const mapServiceSpy = vi.spyOn(mapService, 'zoomToExtent');
      const mapDrawingService = TestBed.inject(MapDrawingService);
      const mapDrawingServiceSpy = vi.spyOn(mapDrawingService, 'drawSearchResultHighlight');
      store.overrideSelector(selectReady, true);

      const searchResultsMock: GeometryWithSrsSearchApiResultMatch = {
        indexType: 'places',
        displayString: 'Some Place',
        score: 1,
        geometry: {type: 'Point', srs: 2056, coordinates: [1, 2]},
      };

      const expectedAction = SearchActions.selectMapSearchResult({
        searchResult: searchResultsMock,
      });
      actions$ = of(expectedAction);
      mapEffects.zoomToAndHighlightSelectedSearchResult$.subscribe(([action]) => {
        expect(mapServiceSpy).toHaveBeenCalledTimes(1);
        expect(mapDrawingServiceSpy).toHaveBeenCalledTimes(1);
        expect(action).toEqual(expectedAction);
      });
    });
  });

  describe('clearSearchTermAfterFeatureInfoOpened$', () => {
    it('dispatches SearchActions.clearSearchTerm() if FeatureInfo is opened', () => {
      actions$ = of(MapUiActions.setFeatureInfoVisibility({isVisible: true}));
      mapEffects.clearSearchTermAfterFeatureInfoOpened$.subscribe((action) => {
        expect(action).toEqual(SearchActions.clearSearchTerm());
      });
    });

    it('dispatches nothing when FeatureINfo is closed', async () => {
      vi.useFakeTimers();

      let newAction;

      actions$ = of(MapUiActions.setFeatureInfoVisibility({isVisible: false}));
      mapEffects.clearSearchTermAfterFeatureInfoOpened$.subscribe((action) => (newAction = action));
      await vi.runAllTimersAsync();

      expect(newAction).toBeUndefined();

      vi.useRealTimers();
    });
  });

  describe('removeHighlightAfterChangingSearchTermOrClearingSearchResult$', () => {
    it('calls mapDrawingService.clearSearchResultHighlight() if on map-page', () => {
      store.overrideSelector(selectUrlState, {
        mainPage: MainPage.Maps,
        isHeadlessPage: false,
        isSimplifiedPage: false,
        previousPage: MainPage.Data,
        keepTemporaryUrlParams: false,
      });

      const mapDrawingService = TestBed.inject(MapDrawingService);
      const mapDrawingServiceSpy = vi.spyOn(mapDrawingService, 'clearSearchResultHighlight');

      actions$ = of(SearchActions.clearSearchTerm());
      mapEffects.removeHighlightAfterChangingSearchTermOrClearingSearchResult$.subscribe(() => {
        expect(mapDrawingServiceSpy).toHaveBeenCalledTimes(1);
      });
    });

    it('dispatches nothing when on any other page than map-page', async () => {
      vi.useFakeTimers();

      store.overrideSelector(selectUrlState, {
        mainPage: MainPage.Start,
        isHeadlessPage: false,
        isSimplifiedPage: false,
        previousPage: MainPage.Data,
        keepTemporaryUrlParams: false,
      });

      let newAction;
      actions$ = of(MapUiActions.setFeatureInfoVisibility({isVisible: false}));
      mapEffects.clearSearchTermAfterFeatureInfoOpened$.subscribe((action) => (newAction = action));
      await vi.runAllTimersAsync();

      expect(newAction).toBeUndefined();

      vi.useRealTimers();
    });
  });

  describe('removeUrlMarkerAfterChangingSearchTermOrClearingSearchResult$', () => {
    const mapPageUrlState = {
      mainPage: MainPage.Maps,
      isHeadlessPage: false,
      isSimplifiedPage: false,
      previousPage: MainPage.Data,
      keepTemporaryUrlParams: false,
    };
    const mapPageParams = {x: 1, y: 2, scale: 3, basemap: 'base', topics: null};

    it.each([
      {name: 'clearSearchTerm', action: SearchActions.clearSearchTerm()},
      {name: 'searchForTerm', action: SearchActions.searchForTerm({term: 'term', options: searchConfig.mapPage.searchOptions})},
      {name: 'removeAllActiveMapItems', action: ActiveMapItemActions.removeAllActiveMapItems()},
    ])('clears the marker and removes the marker URL parameter on $name', async ({action}) => {
      store.overrideSelector(selectUrlState, mapPageUrlState);
      store.overrideSelector(selectQueryParams, {x: '1', y: '2', marker: 'circle'});
      store.overrideSelector(selectMapPageParams, mapPageParams);
      const clearSpy = vi.spyOn(TestBed.inject(MapDrawingService), 'clearUrlMarker');

      actions$ = of(action);
      const actions = await firstValueFrom(mapEffects.removeUrlMarkerAfterChangingSearchTermOrClearingSearchResult$.pipe(toArray()));

      expect(clearSpy).toHaveBeenCalledTimes(1);
      expect(actions).toEqual([UrlActions.setMapPageParams({params: {...mapPageParams, marker: null}})]);
    });

    it('clears the marker layer but does not touch the URL if there is no marker parameter', async () => {
      store.overrideSelector(selectUrlState, mapPageUrlState);
      store.overrideSelector(selectQueryParams, {x: '1', y: '2'});
      store.overrideSelector(selectMapPageParams, mapPageParams);
      const clearSpy = vi.spyOn(TestBed.inject(MapDrawingService), 'clearUrlMarker');

      actions$ = of(SearchActions.clearSearchTerm());
      const actions = await firstValueFrom(mapEffects.removeUrlMarkerAfterChangingSearchTermOrClearingSearchResult$.pipe(toArray()));

      expect(clearSpy).toHaveBeenCalledTimes(1);
      expect(actions).toEqual([]);
    });

    it('does nothing on any other page than map-page', async () => {
      store.overrideSelector(selectUrlState, {...mapPageUrlState, mainPage: MainPage.Start});
      store.overrideSelector(selectQueryParams, {marker: 'circle'});
      store.overrideSelector(selectMapPageParams, mapPageParams);
      const clearSpy = vi.spyOn(TestBed.inject(MapDrawingService), 'clearUrlMarker');

      actions$ = of(SearchActions.clearSearchTerm());
      const actions = await firstValueFrom(mapEffects.removeUrlMarkerAfterChangingSearchTermOrClearingSearchResult$.pipe(toArray()));

      expect(clearSpy).not.toHaveBeenCalled();
      expect(actions).toEqual([]);
    });
  });

  describe('validateSearchUrlParameters$', () => {
    it('dispatches SearchActions.handleInvalidParameters() if search term is undefined', () => {
      const searchIndexString = 'index';
      const searchTerm = undefined;
      const basemapId = 'base';

      const expectedAction = SearchActions.handleInvalidParameters();
      actions$ = of(SearchActions.initializeSearchFromUrlParameters({searchTerm, searchIndex: searchIndexString, basemapId}));
      effects.validateSearchUrlParameters$.subscribe((action) => {
        expect(action).toEqual(expectedAction);
      });
    });
    it('dispatches SearchActions.handleInvalidParameters() if search index is undefined', () => {
      const searchIndexString = undefined;
      const searchTerm = 'term';
      const basemapId = 'base';

      const expectedAction = SearchActions.handleInvalidParameters();
      actions$ = of(SearchActions.initializeSearchFromUrlParameters({searchTerm, searchIndex: searchIndexString, basemapId}));
      effects.validateSearchUrlParameters$.subscribe((action) => {
        expect(action).toEqual(expectedAction);
      });
    });
    it('dispatches SearchActions.searchForTermFromUrlParams() if search index and search term are defined', () => {
      const searchIndexString = 'index';
      const searchTerm = 'term';
      const basemapId = 'base';
      const searchIndex: SearchIndex = {
        indexName: searchIndexString,
        label: searchIndexString,
        active: true,
        indexType: 'activeMapItems',
      };

      const expectedAction = SearchActions.searchForTermFromUrlParams({searchTerm, searchIndex});
      actions$ = of(SearchActions.initializeSearchFromUrlParameters({searchTerm, searchIndex: searchIndexString, basemapId}));
      effects.validateSearchUrlParameters$.subscribe((action) => {
        expect(action).toEqual(expectedAction);
      });
    });
  });
  describe('handleSearchUrlParameter$', () => {
    it('dispatches SeacrchActions.handleEmptyResultsFromUrlSearch if no results are found', () => {
      const searchIndexString = 'index';
      const searchTerm = 'term';
      const searchIndex: SearchIndex = {
        indexName: searchIndexString,
        label: searchIndexString,
        active: true,
        indexType: 'activeMapItems',
      };
      const searchServiceSpy = vi.spyOn(searchService, 'searchIndexes').mockReturnValue(of([]));
      const expectedAction = SearchActions.handleEmptyResultsFromUrlSearch({searchTerm});
      actions$ = of(SearchActions.searchForTermFromUrlParams({searchTerm, searchIndex}));
      effects.handleSearchUrlParameter$.subscribe((action) => {
        expect(searchServiceSpy).toHaveBeenCalledTimes(1);
        expect(searchServiceSpy).toHaveBeenCalledWith(searchTerm, [searchIndex]);
        expect(action).toEqual(expectedAction);
      });
    });
    it('dispatches SeacrchActions.handleEmptyResultsFromUrlSearch if no geometry exist on the best results', () => {
      const searchIndexString = 'index';
      const searchTerm = 'term';
      const searchIndex: SearchIndex = {
        indexName: searchIndexString,
        label: searchIndexString,
        active: true,
        indexType: 'activeMapItems',
      };
      const searchServiceSpy = vi
        .spyOn(searchService, 'searchIndexes')
        .mockReturnValue(of([{indexType: 'index'} as unknown as GeometryWithSrsSearchApiResultMatch]));
      const expectedAction = SearchActions.handleEmptyResultsFromUrlSearch({searchTerm});
      actions$ = of(SearchActions.searchForTermFromUrlParams({searchTerm, searchIndex}));
      effects.handleSearchUrlParameter$.subscribe((action) => {
        expect(searchServiceSpy).toHaveBeenCalledTimes(1);
        expect(searchServiceSpy).toHaveBeenCalledWith(searchTerm, [searchIndex]);
        expect(action).toEqual(expectedAction);
      });
    });
    it('dispatches SearchActions.selectMapSearchResult if a GeometrySearchApiResultMatch is found', () => {
      const searchIndexString = 'index';
      const searchTerm = 'term';
      const searchIndex: SearchIndex = {
        indexName: searchIndexString,
        label: searchIndexString,
        active: true,
        indexType: 'activeMapItems',
      };
      const expectedResult = {
        indexType: 'places',
        displayString: 'result',
        geometry: {} as GeometryWithSrs,
        score: 100,
      } as GeometryWithSrsSearchApiResultMatch;
      const searchServiceSpy = vi.spyOn(searchService, 'searchIndexes').mockReturnValue(of([expectedResult]));
      const expectedAction = SearchActions.selectMapSearchResult({searchResult: expectedResult});
      actions$ = of(SearchActions.searchForTermFromUrlParams({searchTerm, searchIndex}));
      effects.handleSearchUrlParameter$.subscribe((action) => {
        expect(searchServiceSpy).toHaveBeenCalledTimes(1);
        expect(searchServiceSpy).toHaveBeenCalledWith(searchTerm, [searchIndex]);
        expect(action).toEqual(expectedAction);
      });
    });
    it('dispatches SearchActions.setSearchApiError if an error occurs', () => {
      const searchIndexString = 'index';
      const searchTerm = 'term';
      const searchIndex: SearchIndex = {
        indexName: searchIndexString,
        label: searchIndexString,
        active: true,
        indexType: 'activeMapItems',
      };
      const expectedError = new Error('error');
      const searchServiceSpy = vi.spyOn(searchService, 'searchIndexes').mockReturnValue(throwError(() => expectedError));
      const expectedAction = SearchActions.setSearchApiError({error: expectedError});
      actions$ = of(SearchActions.searchForTermFromUrlParams({searchTerm, searchIndex}));
      effects.handleSearchUrlParameter$.subscribe((action) => {
        expect(searchServiceSpy).toHaveBeenCalledTimes(1);
        expect(searchServiceSpy).toHaveBeenCalledWith(searchTerm, [searchIndex]);
        expect(action).toEqual(expectedAction);
      });
    });
  });
  describe('throwErrorForInvalidSearchParameters$', () => {
    it('throws an InvalidSearchParameters error', () => {
      actions$ = of(SearchActions.handleInvalidParameters());
      effects.throwErrorForInvalidSearchParameters$
        .pipe(
          catchError((error: unknown) => {
            const expectedError = new InvalidSearchParameters();
            expect(error).toEqual(expectedError);
            return EMPTY;
          }),
        )
        .subscribe();
    });
  });
  describe('throwErrorForEmptySearchResults$', () => {
    it('throws an NoSearchResultsFoundForParameters error', () => {
      const searchTerm = 'Empty Results';
      actions$ = of(SearchActions.handleEmptyResultsFromUrlSearch({searchTerm}));
      effects.throwErrorForEmptySearchResults$
        .pipe(
          catchError((error: unknown) => {
            const expectedError = new NoSearchResultsFoundForParameters(searchTerm);
            expect(error).toEqual(expectedError);
            return EMPTY;
          }),
        )
        .subscribe();
    });
  });
  describe('resetSearchLoadingState$', () => {
    it('dispatches SeacrchActions.resetLoadingState on SearchActions.handleEmptyResultsFromUrlSearch', () => {
      const expectedAction = SearchActions.resetLoadingState();
      const searchTerm = 'Empty Results';
      actions$ = of(SearchActions.handleEmptyResultsFromUrlSearch({searchTerm}));
      effects.resetSearchLoadingState$.subscribe((action) => {
        expect(action).toEqual(expectedAction);
      });
    });
    it('dispatches SeacrchActions.resetLoadingState on SearchActions.handleInvalidParameters', () => {
      const expectedAction = SearchActions.resetLoadingState();
      actions$ = of(SearchActions.handleInvalidParameters());
      effects.resetSearchLoadingState$.subscribe((action) => {
        expect(action).toEqual(expectedAction);
      });
    });
  });
});
