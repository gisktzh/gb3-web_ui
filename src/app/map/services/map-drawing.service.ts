import {Injectable, effect, inject} from '@angular/core';
import {MapService} from '../interfaces/map.service';
import {GeometryWithSrs, PointWithSrs} from '../../shared/interfaces/geojson-types-with-srs.interface';
import {InternalDrawingLayer} from '../../shared/enums/drawing-layer.enum';
import {selectCurrentGpsLocation} from '../../state/map/reducers/geolocation.reducer';
import {Store} from '@ngrx/store';
import {ConfigService} from '../../shared/services/config.service';
import {selectReady} from '../../state/map/reducers/map-config.reducer';
import {MAP_SERVICE} from '../../app.tokens';

export const ELEVATION_PROFILE_LOCATION_IDENTIFIER = 'elevation_profile_location';
export const STATISTICS_SELECTION_IDENTIFIER = 'statistics';

@Injectable({
  providedIn: 'root',
})
export class MapDrawingService {
  private readonly mapService = inject<MapService>(MAP_SERVICE);
  private readonly store = inject(Store);
  private readonly configService = inject(ConfigService);

  private readonly isMapReady = this.store.selectSignal(selectReady);
  private readonly currentGpsLocation = this.store.selectSignal(selectCurrentGpsLocation);

  constructor() {
    effect(() => {
      if (this.isMapReady()) {
        this.handleGpsLocation(this.currentGpsLocation());
      }
    });
  }

  public drawElevationProfileHoverLocation(geometry: PointWithSrs) {
    this.removeElevationProfileHoverLocation();
    this.mapService.addGeometryToInternalDrawingLayer(
      geometry,
      InternalDrawingLayer.ElevationProfile,
      ELEVATION_PROFILE_LOCATION_IDENTIFIER,
    );
  }

  public removeElevationProfileHoverLocation() {
    this.mapService.removeGeometryFromInternalDrawingLayer(InternalDrawingLayer.ElevationProfile, ELEVATION_PROFILE_LOCATION_IDENTIFIER);
  }

  public drawFeatureInfoHighlight(geometry: GeometryWithSrs) {
    this.mapService.addGeometryToInternalDrawingLayer(geometry, InternalDrawingLayer.FeatureHighlight);
  }

  public clearFeatureInfoHighlight() {
    this.mapService.clearInternalDrawingLayer(InternalDrawingLayer.FeatureHighlight);
  }

  public drawFeatureQueryLocation(geometry: GeometryWithSrs) {
    this.clearFeatureQueryLocation();
    this.mapService.addGeometryToInternalDrawingLayer(geometry, InternalDrawingLayer.FeatureQueryLocation);
  }

  public clearFeatureQueryLocation() {
    this.mapService.clearInternalDrawingLayer(InternalDrawingLayer.FeatureQueryLocation);
  }

  public async startDrawPrintPreview(extentWidth: number, extentHeight: number, rotation: number) {
    await this.mapService.startDrawPrintPreview(extentWidth, extentHeight, rotation);
  }

  public stopDrawPrintPreview() {
    this.mapService.stopDrawPrintPreview();
  }

  public clearDataDownloadSelection() {
    this.mapService.clearInternalDrawingLayer(InternalDrawingLayer.Selection);
  }

  public drawStatisticsArea(geometry: GeometryWithSrs) {
    this.clearStatisticsArea();
    this.mapService.addGeometryToInternalDrawingLayer(geometry, InternalDrawingLayer.StatisticsArea, STATISTICS_SELECTION_IDENTIFIER);
  }

  public clearStatisticsArea() {
    this.mapService.clearInternalDrawingLayer(InternalDrawingLayer.StatisticsArea);
  }

  public drawStatisticsHighlights(geometries: readonly GeometryWithSrs[]) {
    this.clearStatisticsHighlights();
    const uniqueGeometries = new Map(
      geometries.flatMap((geometry) => this.flattenGeometryCollection(geometry)).map((geometry) => [JSON.stringify(geometry), geometry]),
    );
    for (const geometry of uniqueGeometries.values()) {
      this.mapService.addGeometryToInternalDrawingLayer(geometry, InternalDrawingLayer.StatisticsHighlight);
    }
  }

  public clearStatisticsHighlights() {
    this.mapService.clearInternalDrawingLayer(InternalDrawingLayer.StatisticsHighlight);
  }

  public drawSearchResultHighlight(geometry: GeometryWithSrs) {
    this.clearSearchResultHighlight();
    this.mapService.addGeometryToInternalDrawingLayer(geometry, InternalDrawingLayer.SearchResultHighlight);
  }

  public clearSearchResultHighlight() {
    this.mapService.clearInternalDrawingLayer(InternalDrawingLayer.SearchResultHighlight);
  }

  public drawUrlMarker(point: PointWithSrs) {
    this.clearUrlMarker();
    this.mapService.addGeometryToInternalDrawingLayer(point, InternalDrawingLayer.UrlMarker);
  }

  public clearUrlMarker() {
    this.mapService.clearInternalDrawingLayer(InternalDrawingLayer.UrlMarker);
  }

  private flattenGeometryCollection(geometry: GeometryWithSrs): GeometryWithSrs[] {
    if (geometry.type === 'GeometryCollection') {
      return geometry.geometries.flatMap((child) => this.flattenGeometryCollection({...child, srs: geometry.srs}));
    }
    return geometry.coordinates.length > 0 ? [geometry] : [];
  }

  private handleGpsLocation(location: PointWithSrs | undefined): Promise<never> | void {
    this.mapService.clearInternalDrawingLayer(InternalDrawingLayer.LocatePosition);
    if (location) {
      this.mapService.addGeometryToInternalDrawingLayer(location, InternalDrawingLayer.LocatePosition);
      return this.mapService.zoomToPoint(location, this.configService.mapConfig.locateMeZoom);
    }
  }
}
