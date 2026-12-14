import {Injectable, inject} from '@angular/core';
import {Actions, createEffect, ofType} from '@ngrx/effects';
import {from, of, switchMap, tap} from 'rxjs';
import {catchError, map} from 'rxjs';
import {ImportActions} from '../actions/import.actions';
import {Gb3ImportService} from '../../../shared/services/apis/gb3/gb3-import.service';
import {FileImportError, FileValidationError} from '../../../shared/errors/file-upload.errors';
import {SymbolizationToGb3ConverterUtils} from '../../../shared/utils/symbolization-to-gb3-converter.utils';
import {DrawingLayer, DrawingLayerPrefix, UserDrawingLayer} from '../../../shared/enums/drawing-layer.enum';
import {MapService} from '../../../map/interfaces/map.service';
import {ActiveMapItemFactory} from '../../../shared/factories/active-map-item.factory';
import {ActiveMapItemActions} from '../actions/active-map-item.actions';
import {DrawingActions} from '../actions/drawing.actions';
import {DRAWING_SYMBOLS_SERVICE, MAP_SERVICE} from '../../../app.tokens';
import {DrawingSymbolsService} from '../../../shared/interfaces/drawing-symbols-service.interface';
import {GeometryWithSrs} from '../../../shared/interfaces/geojson-types-with-srs.interface';

@Injectable()
export class ImportEffects {
  private readonly actions$ = inject(Actions);
  private readonly mapService = inject<MapService>(MAP_SERVICE);
  private readonly importService = inject(Gb3ImportService);
  private readonly symbolizationToGb3ConverterUtils = inject(SymbolizationToGb3ConverterUtils);
  private readonly drawingSymbolsService = inject<DrawingSymbolsService>(DRAWING_SYMBOLS_SERVICE);

  public requestImportDrawing$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ImportActions.requestDrawingsImport),
      switchMap(({file}) =>
        this.importService.importDrawing(file).pipe(
          map((drawing) => ImportActions.createActiveMapItemFromDrawing({drawing})),
          catchError((error: unknown) => of(ImportActions.setDrawingsImportRequestError({error}))),
        ),
      ),
    );
  });

  public addDrawingToMap$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ImportActions.createActiveMapItemFromDrawing),
      switchMap(({drawing}) =>
        from(
          this.symbolizationToGb3ConverterUtils.convertExternalToInternalRepresentation(
            drawing,
            UserDrawingLayer.Drawings,
            this.drawingSymbolsService,
          ),
        ),
      ),
      map((drawingsToAdd) => {
        const activeMapItem = ActiveMapItemFactory.createDrawingMapItem(UserDrawingLayer.Drawings, DrawingLayerPrefix.Drawing);
        const drawingLayersToOverride: DrawingLayer[] = [];
        this.mapService.removeMapItem(activeMapItem.id);
        activeMapItem.addToMap(this.mapService, 0);
        this.mapService.getToolService().addExistingDrawingsToLayer(drawingsToAdd, UserDrawingLayer.Drawings);
        drawingLayersToOverride.push(activeMapItem.settings.drawingLayer);

        return ImportActions.addDrawingToMap({activeMapItem, drawingLayersToOverride, drawingsToAdd});
      }),
    );
  });

  public zoomToImportedDrawings$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(ImportActions.addDrawingToMap),
        tap(({drawingsToAdd}) => {
          if (drawingsToAdd.length === 0) {
            return;
          }
          const geometry: GeometryWithSrs = {
            type: 'GeometryCollection',
            geometries: drawingsToAdd.map((drawing) => drawing.geometry),
            srs: drawingsToAdd[0].geometry.srs,
          };
          void this.mapService.zoomToExtent(geometry);
        }),
      );
    },
    {dispatch: false},
  );

  public addDrawingToActiveMapItems$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ImportActions.addDrawingToMap),
      map(({activeMapItem}) => ActiveMapItemActions.addActiveMapItem({activeMapItem, position: 0})),
    );
  });

  public overrideExistingDrawings$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ImportActions.addDrawingToMap),
      map(({drawingLayersToOverride, drawingsToAdd}) =>
        DrawingActions.overwriteDrawingLayersWithDrawings({layersToOverride: drawingLayersToOverride, drawingsToAdd}),
      ),
    );
  });

  public resetLoadingStateAfterSuccessfullyAddingDrawingToMap$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(ImportActions.addDrawingToMap),
      map(() => ImportActions.resetDrawingImportState()),
    );
  });

  public throwImportDrawingsRequestError$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(ImportActions.setDrawingsImportRequestError),
        tap(({error}) => {
          throw new FileImportError(error);
        }),
      );
    },
    {dispatch: false},
  );

  public throwFileValidationError$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(ImportActions.setFileValidationError),
        tap(({errorMessage}) => {
          throw new FileValidationError(errorMessage);
        }),
      );
    },
    {dispatch: false},
  );
}
