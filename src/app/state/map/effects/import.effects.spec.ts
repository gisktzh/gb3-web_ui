import {Gb3ImportService} from '../../../shared/services/apis/gb3/gb3-import.service';
import {ImportEffects} from './import.effects';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {EMPTY, Observable, of, throwError} from 'rxjs';
import {Action} from '@ngrx/store';
import {TestBed} from '@angular/core/testing';
import {provideMockActions} from '@ngrx/effects/testing';
import {Gb3VectorLayer} from '../../../shared/interfaces/gb3-vector-layer.interface';
import {ImportActions} from '../actions/import.actions';
import {MapServiceStub} from '../../../testing/map-testing/map.service.stub';
import {catchError} from 'rxjs';
import {FileImportError, FileValidationError} from '../../../shared/errors/file-upload.errors';
import {DrawingLayerPrefix, UserDrawingLayer} from '../../../shared/enums/drawing-layer.enum';
import {ActiveMapItemFactory} from '../../../shared/factories/active-map-item.factory';
import {ActiveMapItemActions} from '../actions/active-map-item.actions';
import {DrawingActions} from '../actions/drawing.actions';
import {Gb3StyledInternalDrawingRepresentation} from '../../../shared/interfaces/internal-drawing-representation.interface';
import {SymbolizationToGb3ConverterUtils} from '../../../shared/utils/symbolization-to-gb3-converter.utils';
import {provideHttpClientTesting} from '@angular/common/http/testing';
import {MinimalGeometriesUtils} from '../../../testing/map-testing/minimal-geometries.utils';
import {provideHttpClient, withInterceptorsFromDi} from '@angular/common/http';
import {DRAWING_SYMBOLS_SERVICE, MAP_SERVICE} from '../../../app.tokens';
import {DrawingSymbolServiceStub} from 'src/app/testing/map-testing/drawing-symbol-service.stub';

describe('ImportEffects', () => {
  let actions$: Observable<Action>;
  let store: MockStore;
  let effects: ImportEffects;
  let gb3ImportService: Gb3ImportService;
  let symbolizationToGb3ConverterUtils: SymbolizationToGb3ConverterUtils;
  beforeEach(() => {
    actions$ = new Observable<Action>();

    TestBed.configureTestingModule({
      imports: [],
      providers: [
        ImportEffects,
        provideMockActions(() => actions$),
        provideMockStore(),
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        {provide: MAP_SERVICE, useClass: MapServiceStub},
        {provide: DRAWING_SYMBOLS_SERVICE, useClass: DrawingSymbolServiceStub},
      ],
    });
    effects = TestBed.inject(ImportEffects);
    store = TestBed.inject(MockStore);
    gb3ImportService = TestBed.inject(Gb3ImportService);
    symbolizationToGb3ConverterUtils = TestBed.inject(SymbolizationToGb3ConverterUtils);
  });

  afterEach(() => {
    store.resetSelectors();
  });

  describe('requestImportDrawings$', () => {
    it('calls ImportService.importDrawing and dispatches ImportActions.createActiveMapItemFromDrawing', () => {
      const expectedDrawing: Gb3VectorLayer = {
        type: 'Vector',
        geojson: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {
                id: 'test',
                style: 'style',
                tool: 'polyline',
              },
              geometry: MinimalGeometriesUtils.getMinimalLineString(2056),
            },
          ],
        },
        styles: {},
      };
      const file: File = new File([], 'test');
      const gb3ImportServiceSpy = vi.spyOn(gb3ImportService, 'importDrawing').mockReturnValue(of(expectedDrawing));

      actions$ = of(ImportActions.requestDrawingsImport({file}));
      effects.requestImportDrawing$.subscribe((action) => {
        expect(gb3ImportServiceSpy).toHaveBeenCalledTimes(1);
        expect(gb3ImportServiceSpy).toHaveBeenCalledWith(file);
        expect(action).toEqual(ImportActions.createActiveMapItemFromDrawing({drawing: expectedDrawing}));
      });
    });
    it('disaptches ImportService.setDrawingsImportRequestError on error', () => {
      const expectedError = new Error('oh no! butterfingers');
      const file: File = new File([], 'test');
      const gb3ImportServiceSpy = vi.spyOn(gb3ImportService, 'importDrawing').mockReturnValue(throwError(() => expectedError));

      actions$ = of(ImportActions.requestDrawingsImport({file}));
      effects.requestImportDrawing$.subscribe((action) => {
        expect(gb3ImportServiceSpy).toHaveBeenCalledTimes(1);
        expect(gb3ImportServiceSpy).toHaveBeenCalledWith(file);
        expect(action).toEqual(ImportActions.setDrawingsImportRequestError({error: expectedError}));
      });
    });
  });
  describe('addDrawingToMap$', () => {
    it('dispatches ImportActions.addDrawingToMap', () => {
      const mockDrawing: Gb3VectorLayer = {
        type: 'Vector',
        geojson: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {
                id: 'test',
                style: 'style',
                tool: 'polyline',
              },
              geometry: {
                type: 'LineString',
                coordinates: [
                  [0, 0],
                  [1, 1],
                ],
              },
            },
          ],
        },
        styles: {},
      };
      const activeMapItem = ActiveMapItemFactory.createDrawingMapItem(UserDrawingLayer.Drawings, DrawingLayerPrefix.Drawing);
      const drawingLayersToOverride = [UserDrawingLayer.Drawings];
      symbolizationToGb3ConverterUtils
        .convertExternalToInternalRepresentation(mockDrawing, UserDrawingLayer.Drawings, TestBed.inject(DRAWING_SYMBOLS_SERVICE))
        .then((drawingsToAdd) => {
          const converterSpy = vi
            .spyOn(symbolizationToGb3ConverterUtils, 'convertExternalToInternalRepresentation')
            .mockReturnValue(Promise.resolve(drawingsToAdd));
          const mapServiceSpy = vi.spyOn(TestBed.inject(MAP_SERVICE), 'removeMapItem');
          const toolServiceSpy = vi.spyOn(TestBed.inject(MAP_SERVICE).getToolService(), 'addExistingDrawingsToLayer');
          actions$ = of(ImportActions.createActiveMapItemFromDrawing({drawing: mockDrawing}));
          effects.addDrawingToMap$.subscribe((action) => {
            expect(converterSpy).toHaveBeenCalledTimes(1);
            expect(converterSpy).toHaveBeenCalledWith(mockDrawing, UserDrawingLayer.Drawings, TestBed.inject(DRAWING_SYMBOLS_SERVICE));
            expect(mapServiceSpy).toHaveBeenCalledTimes(1);
            expect(mapServiceSpy).toHaveBeenCalledWith(activeMapItem.id);
            expect(toolServiceSpy).toHaveBeenCalledTimes(1);
            expect(toolServiceSpy).toHaveBeenCalledWith(drawingsToAdd, UserDrawingLayer.Drawings);
            expect(action).toEqual(ImportActions.addDrawingToMap({activeMapItem, drawingLayersToOverride, drawingsToAdd}));
          });
        });
    });
  });

  describe('addDrawingToActiveMapItmes$', () => {
    it('dispatches ActiveMapItemActions.addActiveMapItem', () => {
      const activeMapItem = ActiveMapItemFactory.createDrawingMapItem(UserDrawingLayer.Drawings, DrawingLayerPrefix.Drawing);
      actions$ = of(
        ImportActions.addDrawingToMap({activeMapItem, drawingLayersToOverride: [UserDrawingLayer.Drawings], drawingsToAdd: []}),
      );
      effects.addDrawingToActiveMapItems$.subscribe((action) => {
        expect(action).toEqual(ActiveMapItemActions.addActiveMapItem({activeMapItem, position: 0}));
      });
    });
  });
  describe('zoomToImportedDrawings$', () => {
    const activeMapItem = ActiveMapItemFactory.createDrawingMapItem(UserDrawingLayer.Drawings, DrawingLayerPrefix.Drawing);

    it('zooms to the combined geometry of all imported drawings', () => {
      const zoomSpy = vi.spyOn(TestBed.inject(MAP_SERVICE), 'zoomToExtent');
      const geometries = [MinimalGeometriesUtils.getMinimalPoint(2056), MinimalGeometriesUtils.getMinimalLineString(2056)];
      const drawingsToAdd = geometries.map((geometry) => ({geometry}) as Gb3StyledInternalDrawingRepresentation);

      actions$ = of(ImportActions.addDrawingToMap({activeMapItem, drawingLayersToOverride: [], drawingsToAdd}));
      effects.zoomToImportedDrawings$.subscribe();

      expect(zoomSpy).toHaveBeenCalledExactlyOnceWith({type: 'GeometryCollection', geometries, srs: 2056});
    });

    it('does not zoom if nothing was imported', () => {
      const zoomSpy = vi.spyOn(TestBed.inject(MAP_SERVICE), 'zoomToExtent');

      actions$ = of(ImportActions.addDrawingToMap({activeMapItem, drawingLayersToOverride: [], drawingsToAdd: []}));
      effects.zoomToImportedDrawings$.subscribe();

      expect(zoomSpy).not.toHaveBeenCalled();
    });
  });
  describe('overrideExistingDrawings$', () => {
    it('dispatches DrawingActions.overwriteDrawingLayersWithDrawings', () => {
      const activeMapItem = ActiveMapItemFactory.createDrawingMapItem(UserDrawingLayer.Drawings, DrawingLayerPrefix.Drawing);
      const layersToOverride = [UserDrawingLayer.Drawings];
      const drawingsToAdd: Gb3StyledInternalDrawingRepresentation[] = [];
      actions$ = of(ImportActions.addDrawingToMap({activeMapItem, drawingLayersToOverride: layersToOverride, drawingsToAdd}));
      effects.overrideExistingDrawings$.subscribe((action) => {
        expect(action).toEqual(DrawingActions.overwriteDrawingLayersWithDrawings({layersToOverride, drawingsToAdd}));
      });
    });
  });
  describe('resetLoadingStateAfterSuccessfullyAddingDrawingToMap$', () => {
    it('dispatches ImportActions.resetLoadingStateAfterSuccessfullyAddingDrawingToMap$', () => {
      const activeMapItem = ActiveMapItemFactory.createDrawingMapItem(UserDrawingLayer.Drawings, DrawingLayerPrefix.Drawing);
      const layersToOverride = [UserDrawingLayer.Drawings];
      const drawingsToAdd: Gb3StyledInternalDrawingRepresentation[] = [];
      actions$ = of(ImportActions.addDrawingToMap({activeMapItem, drawingLayersToOverride: layersToOverride, drawingsToAdd}));
      effects.resetLoadingStateAfterSuccessfullyAddingDrawingToMap$.subscribe((action) => {
        expect(action).toEqual(ImportActions.resetDrawingImportState());
      });
    });
  });
  describe('throwImportDrawingsRequestError$', () => {
    it('throws a DrawingCouldNotBeExported error', () => {
      const expectedOriginalError = new Error('oh no! butterfingers');

      actions$ = of(ImportActions.setDrawingsImportRequestError({error: expectedOriginalError}));
      effects.throwImportDrawingsRequestError$
        .pipe(
          catchError((error: unknown) => {
            const expectedError = new FileImportError(expectedOriginalError);
            expect(error).toEqual(expectedError);
            return EMPTY;
          }),
        )
        .subscribe();
    });
  });
  describe('throwFileValidationError$', () => {
    it('throws a FileValidationError error', () => {
      const errorMessage = 'oh no! butterfingers';

      actions$ = of(ImportActions.setFileValidationError({errorMessage}));
      effects.throwFileValidationError$
        .pipe(
          catchError((error: unknown) => {
            const expectedError = new FileValidationError(errorMessage);
            expect(error).toEqual(expectedError);
            return EMPTY;
          }),
        )
        .subscribe();
    });
  });
});
