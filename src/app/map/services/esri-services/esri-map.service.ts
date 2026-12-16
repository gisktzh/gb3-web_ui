import {EsriStylesLoaderService} from './esri-styles-loader.service';
import {ErrorHandler, Injectable, computed, effect, inject, signal, untracked} from '@angular/core';
import esriConfig from '@arcgis/core/config';
import * as affineTransformOperator from '@arcgis/core/geometry/operators/affineTransformOperator.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import {Store} from '@ngrx/store';
import {AuthService} from '../../../auth/auth.service';
import {InternalDrawingLayer} from '../../../shared/enums/drawing-layer.enum';
import {GeometryWithSrs, PointWithSrs, PolygonWithSrs} from '../../../shared/interfaces/geojson-types-with-srs.interface';
import {
  TimeSliderConfiguration,
  TimeSliderLayerSource,
  TimeSliderParameterSource,
  WmsFilterValue,
} from '../../../shared/interfaces/topic.interface';
import {ConfigService} from '../../../shared/services/config.service';
import {Basemap as BasemapDefinition} from '../../../shared/interfaces/basemap.interface';
import {LoadingState} from '../../../shared/types/loading-state.type';
import {ViewProcessState} from '../../../shared/types/view-process-state.type';
import {ZoomType} from '../../../shared/types/zoom.type';
import {PrintUtils} from '../../../shared/utils/print.utils';
import {selectIsAuthenticated} from '../../../state/auth/reducers/auth-status.reducer';
import {ActiveMapItemActions} from '../../../state/map/actions/active-map-item.actions';
import {MapConfigActions} from '../../../state/map/actions/map-config.actions';
import {selectAllItems} from '../../../state/map/selectors/active-map-items.selector';
import {selectDrawings} from '../../../state/map/reducers/drawing.reducer';
import {selectActiveBasemapId, selectMapConfigState, selectRotation} from '../../../state/map/reducers/map-config.reducer';
import {MapConfigState} from '../../../state/map/states/map-config.state';
import {MapService} from '../../interfaces/map.service';
import {TimeExtent} from '../../interfaces/time-extent.interface';
import {ActiveMapItem} from '../../models/active-map-item.model';
import {DrawingActiveMapItem} from '../../models/implementations/drawing.model';
import {Gb2WmsActiveMapItem} from '../../models/implementations/gb2-wms.model';
import {BasemapConfigService} from '../basemap-config.service';
import {EsriMapViewService} from './esri-map-view.service';
import {EsriSymbolizationService} from './esri-symbolization.service';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils';
import {GeoJSONMapperService} from './geo-json-mapper.service';
import wmsAuthAndUrlOverrideInterceptorFactory from './interceptors/override-wms-url.interceptor';
import {EsriToolService} from './tool-service/esri-tool.service';
import {ToolService} from '../../interfaces/tool.service';
import {TransformationService} from './transformation.service';
import {ExternalWmsActiveMapItem} from '../../models/implementations/external-wms.model';
import {ExternalKmlActiveMapItem} from '../../models/implementations/external-kml.model';
import {ExternalWmsLayer} from '../../../shared/interfaces/external-layer.interface';
import {Gb3TopicsService} from '../../../shared/services/apis/gb3/gb3-topics.service';
import {InitialMapExtentService} from '../initial-map-extent.service';
import {MapConstants} from '../../../shared/constants/map.constants';
import {HitTestSelectionUtils} from './utils/hit-test-selection.utils';
import * as intl from '@arcgis/core/intl';
import {TimeSliderService} from '../time-slider.service';
import {ZoomExtentMissing} from './errors/esri.errors';
import {SymbolUnion} from '@arcgis/core/symbols/types';
import {GeometryUnion} from '@arcgis/core/geometry/types';
import {hasNonNullishProperty} from './type-guards/esri-nullish.type-guard';
import Transformation from '@arcgis/core/geometry/operators/support/Transformation';
import KMLLayer from '@arcgis/core/layers/KMLLayer';
import Point from '@arcgis/core/geometry/Point';
import Extent from '@arcgis/core/geometry/Extent';
import SpatialReference from '@arcgis/core/geometry/SpatialReference';
import WMSLayer, {WMSLayerFormatType} from '@arcgis/core/layers/WMSLayer';
import WMTSLayer from '@arcgis/core/layers/WMTSLayer';
import Graphic from '@arcgis/core/Graphic';
import WMSSublayer, {WMSSublayerProperties} from '@arcgis/core/layers/support/WMSSublayer';
import Basemap from '@arcgis/core/Basemap';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import MapView from '@arcgis/core/views/MapView';
import TileInfo from '@arcgis/core/layers/support/TileInfo';
import {EsriLoadStatus} from './types/esri-load-status.type';
import * as distanceOperator from '@arcgis/core/geometry/operators/distanceOperator.js';
import {TIME_SERVICE} from '../../../app.tokens';
import {selectActiveTool} from 'src/app/state/map/reducers/tool.reducer';
import {EsriGraphicToInternalDrawingRepresentationUtils} from './utils/esri-graphic-to-internal-drawing-representation.utils';
import {Gb3StyledInternalDrawingRepresentation} from 'src/app/shared/interfaces/internal-drawing-representation.interface';
import Layer from '@arcgis/core/layers/Layer';
import {KMLSublayerProperties} from '@arcgis/core/layers/support/KMLSublayer';
import {GraphicHit} from '@arcgis/core/views/types';
import EsriMap from '@arcgis/core/Map';
import LayerView from '@arcgis/core/views/layers/LayerView';
import {RequestInterceptor} from '@arcgis/core/request/types';
import {ResourceHandle} from '@arcgis/core/core/Handles';
import {ClickEvent, LayerViewCreateEvent} from '@arcgis/core/views/input/types';
import {MapViewPadding} from '../../../shared/interfaces/map-view-padding.interface';
import {FeatureHighlightSource, FeatureInfoScaleRange} from '../../../shared/interfaces/feature-highlight.interface';
import {
  getVisibleFeatureInfoScale,
  intersectFeatureInfoScaleRanges,
  isAboveMinFeatureInfoScaleRange,
  isInFeatureInfoScaleRange,
} from '../../../shared/utils/feature-info-scale.utils';
import {distinctUntilChanged, Observable, of, switchMap} from 'rxjs';
import {calculateBoundingBox} from '../../../shared/utils/geojson-bounds.utils';
import {EsriMouseButtonType} from './types/esri-mouse-button-type.type';

const DEFAULT_POINT_ZOOM_EXTENT_SCALE = 750;

const DEFAULT_COPYRIGHT = '© Kanton Zürich and MapServer Developers';
const NO_VIEW_PADDING: MapViewPadding = {top: 0, right: 0, bottom: 0, left: 0};

@Injectable({
  providedIn: 'root',
})
export class EsriMapService implements MapService {
  private readonly store = inject(Store);
  private readonly stylesLoader = inject(EsriStylesLoaderService);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly transformationService = inject(TransformationService);
  private readonly geoJSONMapperService = inject(GeoJSONMapperService);
  private readonly basemapConfigService = inject(BasemapConfigService);
  private readonly configService = inject(ConfigService);
  private readonly authService = inject(AuthService);
  private readonly esriSymbolizationService = inject(EsriSymbolizationService);
  private readonly esriMapViewService = inject(EsriMapViewService);
  private readonly esriToolService = inject(EsriToolService);
  private readonly gb3TopicsService = inject(Gb3TopicsService);
  private readonly initialMapExtentService = inject(InitialMapExtentService);
  private readonly timeSliderService = inject(TimeSliderService);
  private readonly timeService = inject(TIME_SERVICE);

  private effectiveMaxZoom = 23;
  private effectiveMinZoom = 0;
  private effectiveMinScale = 0;
  private readonly isToolActive = computed(() => !!this.activeTool());
  private readonly defaultMapConfig: MapConfigState = this.configService.mapConfig.defaultMapConfig;
  private readonly numberOfDrawingLayers = Object.keys(InternalDrawingLayer).length;
  private readonly activeBasemapId = this.store.selectSignal(selectActiveBasemapId);
  private readonly rotation = this.store.selectSignal(selectRotation);
  private readonly isAuthenticated = this.store.selectSignal(selectIsAuthenticated);
  private readonly activeTool = this.store.selectSignal(selectActiveTool);
  private readonly mapConfigState = this.store.selectSignal(selectMapConfigState);
  private readonly activeMapItems = this.store.selectSignal(selectAllItems);
  private readonly drawings = this.store.selectSignal(selectDrawings);
  // starting with Arcgis v5, this cast is necessary since we also supply the mode, which is not exposed by config
  private readonly wmsImageFormatMimeType: WMSLayerFormatType = this.configService.gb2Config.wmsFormatMimeType as WMSLayerFormatType;
  public readonly mapInitialized = signal(false);
  private readonly printPreviewHandle = signal<ResourceHandle | null>(null);
  private readonly previousPrintPreviewHandle = signal<ResourceHandle | null>(null);
  public readonly mapContainerElement = signal<HTMLDivElement | null>(null);
  private readonly isEditModeActive = signal(false);
  private viewLifetime: AbortController | undefined;
  private readonly viewPadding = signal<MapViewPadding | undefined>(undefined, {
    equal: (a, b) => a?.top === b?.top && a?.left === b?.left && a?.bottom === b?.bottom && a?.right === b?.right,
  });

  constructor() {
    /**
     * Because the GetCapabalities response often sends a non-secure http://wms.zh.ch response, Esri Javascript API fails on https
     * environments to attach the token above if the urls is set to http://wms.zh.ch; because it automatically upgrades insecure links to
     * https to avoid mixed-content. This configuration forces the WMS to be upgraded to https.
     */
    esriConfig.request.httpsDomains?.push('wms.zh.ch');
    /**
     * The Esri API uses the browser's locale settings to determine the language of the map. This can be overridden by setting the locale
     */
    intl.setLocale('de');

    effect(() => {
      /**
       * This effect tracks the active print preview handle changes and automatically destroys old handles properly.
       * Otherwise this could result in potential memory leaks as we could lose the reference to
       * an old (but still active) handle which will be still active in the background forever.
       */
      const previousHandle = untracked(() => this.previousPrintPreviewHandle());
      if (previousHandle) {
        previousHandle.remove();
      }

      this.previousPrintPreviewHandle.set(this.printPreviewHandle());
    });

    effect(() => {
      // Create dependency on isAuthenticated
      this.isAuthenticated();
      // We need several interceptors to trick ESRI Javascript API into working with the intricacies of the ZH GB2 configurations.
      const newInterceptor = this.getWmsOverrideInterceptor(this.authService.getAccessToken());
      esriConfig.request.interceptors = []; // pop existing as soon as we add more interceptors
      esriConfig.request.interceptors.push(newInterceptor);
    });

    effect(() => {
      const activeBaseMapId = this.activeBasemapId();
      if (activeBaseMapId && untracked(() => this.esriMapViewService.mapView())) {
        this.switchBasemap(activeBaseMapId);
      }
    });

    effect(() => {
      const viewPadding = this.viewPadding();
      const mapView = untracked(() => this.esriMapViewService.mapView());
      if (mapView) {
        mapView.padding = viewPadding ?? NO_VIEW_PADDING;
      }
    });

    effect(() => {
      const rotation = this.rotation();
      if (rotation === 0 && untracked(() => this.esriMapViewService.mapView())) {
        this.setRotationAngle(rotation);
      }
    });

    effect(() => {
      const mapViewContainer = untracked(() => this.esriMapViewService.mapView())?.container;
      if (mapViewContainer) {
        mapViewContainer.style.cursor = this.isToolActive() ? 'wait' : 'default';
      }
    });

    effect((onCleanup) => {
      const container = this.mapContainerElement();
      if (!container) {
        return;
      }

      let cancelled = false;
      onCleanup(() => (cancelled = true));
      void this.initializeMap(container, () => cancelled || this.mapContainerElement() !== container).catch((error: unknown) => {
        if (!cancelled && this.mapContainerElement() === container) {
          this.mapInitialized.set(false);
          this.errorHandler.handleError(error);
        }
      });
    });
  }

  private async initializeMap(container: HTMLDivElement, isCancelled: () => boolean): Promise<void> {
    await this.stylesLoader.ensureLoaded();
    if (isCancelled()) {
      return;
    }

    this.mapInitialized.set(true);
    const config = this.mapConfigState();
    const activeMapItems = this.activeMapItems();
    const drawings = this.drawings();
    const {x, y} = config.center;
    const {minScale, maxScale} = config.scaleSettings;
    const {scale, srsId, activeBasemapId} = config;
    const mapInstance = this.createMap(activeBasemapId);
    this.setMapView(mapInstance, {x, y}, srsId, {scale, minScale, maxScale}, container);
    this.attachMapViewListeners();
    this.initDrawingLayers();
    await Promise.all(
      activeMapItems.map(async (mapItem, position) => {
        mapItem.addToMap(this, position);
        if (mapItem instanceof DrawingActiveMapItem) {
          const drawingsToAdd = drawings.filter((drawing) => drawing.source === mapItem.settings.drawingLayer);
          await this.esriToolService.addExistingDrawingsToLayer(drawingsToAdd, mapItem.settings.drawingLayer);
        }
      }),
    );
    if (!isCancelled()) {
      this.store.dispatch(MapConfigActions.markMapServiceAsInitialized());
    }
  }

  public getMapView(): MapView {
    return this.esriMapViewService.getMapView();
  }

  public deInit() {
    const view = this.esriMapViewService.mapView();
    this.viewLifetime?.abort();
    this.viewLifetime = undefined;
    this.esriMapViewService.mapView.set(undefined);
    view?.destroy();
    this.mapInitialized.set(false);
    this.mapContainerElement.set(null);
    this.viewPadding.set(undefined);
    this.store.dispatch(MapConfigActions.markMapServiceAsDeinitialized());
  }

  public setViewPadding(padding: MapViewPadding | undefined) {
    const copiedPadding = padding ? {...padding} : undefined;
    this.viewPadding.set(copiedPadding);
  }

  public removeGeometryFromInternalDrawingLayer(drawingLayer: InternalDrawingLayer, id: string): void {
    const layer = this.getInternalDrawingLayer(drawingLayer);
    if (layer && layer instanceof GraphicsLayer) {
      const graphicsToBeRemoved = layer.graphics.filter((graphic) => graphic.attributes[MapConstants.DRAWING_IDENTIFIER] === id).toArray();
      layer.removeMany(graphicsToBeRemoved);
    }
  }

  public moveLayerToTop(mapItem: ActiveMapItem) {
    const esriLayer = this.esriMapViewService.findEsriLayer(mapItem.id);
    const map = this.getMapView().map;

    if (esriLayer && map) {
      map.layers.reorder(esriLayer, map.layers.length - this.numberOfDrawingLayers - 1);
    }
  }

  public setScale(scale: number) {
    this.getMapView().scale = scale;
  }

  public handleZoom(zoomType: ZoomType) {
    const currentZoom = Math.floor(this.getMapView().zoom);
    switch (zoomType) {
      case 'zoomIn': {
        const zoomTo = currentZoom + 1;
        if (zoomTo <= this.effectiveMaxZoom) {
          this.getMapView().zoom = zoomTo;
        }
        break;
      }
      case 'zoomOut': {
        const zoomTo = currentZoom - 1;
        const currentScale = this.getMapView().scale;
        // also check for currentscale, because we might be at the lowest zoomlevel, but not yet at the lowest scale
        if (zoomTo >= this.effectiveMinZoom || currentScale <= this.effectiveMinScale) {
          this.getMapView().zoom = zoomTo;
        }
      }
    }
  }

  public addDrawingLayer(mapItem: DrawingActiveMapItem, position: number) {
    if (this.esriMapViewService.findEsriLayer(mapItem.id)) {
      return;
    }
    const graphicsLayer = new GraphicsLayer({
      id: mapItem.id,
    });
    const index = this.getIndexForPosition(position);
    this.getMapView().map?.add(graphicsLayer, index);
  }

  public addGb2WmsLayer(mapItem: Gb2WmsActiveMapItem, position: number) {
    if (this.esriMapViewService.findEsriLayer(mapItem.id)) {
      return;
    }
    const esriLayer = this.createWmsLayer(
      mapItem.id,
      mapItem.title,
      mapItem.settings.url,
      mapItem.visible,
      mapItem.opacity,
      mapItem.settings.layers.map((layer): ExternalWmsLayer => ({
        type: 'wms',
        id: layer.id,
        name: layer.layer,
        title: layer.title,
        visible: layer.visible,
      })),
      this.wmsImageFormatMimeType,
    );
    // Configure the first image request before attaching the layer; refresh is only needed for runtime changes.
    if (mapItem.settings.timeSliderExtent) {
      // apply initial time slider settings
      this.setEsriTimeSliderExtent(mapItem.settings.timeSliderExtent, mapItem, esriLayer, false);
    }
    if (mapItem.settings.filterConfigurations) {
      const attributeFilterParameters = this.gb3TopicsService.transformFilterConfigurationToParameters(
        mapItem.settings.filterConfigurations,
      );
      // apply initial attribute filter settings
      this.setEsriAttributeFilters(attributeFilterParameters, esriLayer, false);
    }
    this.addLayer(esriLayer, position);
  }

  public addExternalWmsLayer(mapItem: ExternalWmsActiveMapItem, position: number) {
    if (this.esriMapViewService.findEsriLayer(mapItem.id)) {
      return;
    }
    const esriLayer = this.createWmsLayer(
      mapItem.id,
      mapItem.title,
      mapItem.settings.url,
      mapItem.visible,
      mapItem.opacity,
      mapItem.settings.layers,
      mapItem.settings.imageFormat as WMSLayerFormatType,
    );
    this.addLayer(esriLayer, position);
  }

  public addExternalKmlLayer(mapItem: ExternalKmlActiveMapItem, position: number) {
    if (this.esriMapViewService.findEsriLayer(mapItem.id)) {
      return;
    }
    const esriLayer: Layer = new KMLLayer({
      id: mapItem.id,
      title: mapItem.title,
      url: mapItem.settings.url,
      visible: mapItem.visible,
      opacity: mapItem.opacity,
      sublayers: mapItem.settings.layers
        .map((layer): KMLSublayerProperties => {
          return {
            id: layer.id,
            title: layer.title,
            visible: layer.visible,
          };
        })
        .reverse(), // reverse the order of the sublayers because the order in the GB3 interfaces (Topic, ActiveMapItem) is inverted to the
      // order of the KML specifications
    });
    this.addLayer(esriLayer, position);
  }

  public removeMapItem(id: string) {
    const esriLayer = this.esriMapViewService.findEsriLayer(id);
    if (esriLayer) {
      this.getMapView().map?.remove(esriLayer);
    }
  }

  public removeAllMapItems() {
    // remove all non-internal layers
    const nonInternalLayers = this.getMapView().map?.layers.filter(
      (layer) => !layer.id.startsWith(this.configService.mapConfig.internalLayerPrefix),
    );
    if (nonInternalLayers) {
      this.getMapView().map?.removeMany(nonInternalLayers.toArray());
    }

    // clear all internal graphic layers
    const internalLayers = this.getMapView().map?.layers.filter(
      (layer) => layer.id.startsWith(this.configService.mapConfig.internalLayerPrefix) && layer instanceof GraphicsLayer,
    );
    internalLayers?.forEach((internalLayer) => {
      (internalLayer as GraphicsLayer).removeAll();
    });
  }

  public assignMapElement(container: HTMLDivElement) {
    this.mapContainerElement.set(container);
  }

  public setOpacity(opacity: number, mapItem: ActiveMapItem): void {
    const esriLayer = this.esriMapViewService.findEsriLayer(mapItem.id);
    if (esriLayer) {
      esriLayer.opacity = opacity;
    }
  }

  public setVisibility(visible: boolean, mapItem: ActiveMapItem): void {
    const esriLayer = this.esriMapViewService.findEsriLayer(mapItem.id);
    if (esriLayer) {
      esriLayer.visible = visible;
    }
  }

  public resetExtent() {
    const padding = this.viewPadding();
    const {x, y, scale} = padding
      ? this.initialMapExtentService.calculateInitialExtentForPaddedView(padding)
      : this.initialMapExtentService.calculateInitialExtent();
    this.getMapView().center = new Point({x, y, spatialReference: new SpatialReference({wkid: this.defaultMapConfig.srsId})});
    this.getMapView().scale = scale;
  }

  public setSublayerVisibility(visible: boolean, mapItem: ActiveMapItem, layerId: number) {
    const esriLayer = this.esriMapViewService.findEsriLayer(mapItem.id);
    if (esriLayer && esriLayer instanceof WMSLayer) {
      const esriSubLayer = esriLayer.sublayers.find((sl) => sl.id === layerId);
      if (esriSubLayer) {
        esriSubLayer.visible = visible;
      }
    }
  }

  public setMapCenter(center: PointWithSrs): Promise<never> {
    return this.getMapView().goTo({
      center: this.createGeoReferencedPoint(center),
    }) as never;
  }

  public setTimeSliderExtent(timeExtent: TimeExtent, mapItem: Gb2WmsActiveMapItem) {
    const esriLayer = this.esriMapViewService.findEsriLayer(mapItem.id);

    if (esriLayer) {
      this.setEsriTimeSliderExtent(timeExtent, mapItem, esriLayer);
    }
  }

  public setAttributeFilters(attributeFilterParameters: WmsFilterValue[], mapItem: Gb2WmsActiveMapItem) {
    const esriLayer = this.esriMapViewService.findEsriLayer(mapItem.id);

    if (esriLayer) {
      this.setEsriAttributeFilters(attributeFilterParameters, esriLayer);
    }
  }

  public reorderMapItem(previousPosition: number, currentPosition: number) {
    /**
     * `position` is the map/layer position from the state/GUI: lowest position <=> highest visibility
     * `index` is the position inside the Esri layer array. It's inverse to the position from the state/GUI: the lowest index <=> lowest
     * visibility. Additionally, there is a number of default layers that must always keep the highest visibility (e.g. highlight layer)
     * independent from the state/GUI layers.
     */
    const previousIndex = this.getNumberOfNonDrawingLayers() - 1 - previousPosition;
    const currentIndex = this.getNumberOfNonDrawingLayers() - 1 - currentPosition;

    const layer = this.getMapView().map?.layers.getItemAt(previousIndex);
    if (layer) {
      this.getMapView().map?.layers.reorder(layer, currentIndex);
    }
  }

  public reorderSublayer(mapItem: ActiveMapItem, previousPosition: number, currentPosition: number) {
    const esriLayer = this.esriMapViewService.findEsriLayer(mapItem.id);
    if (esriLayer && esriLayer instanceof WMSLayer) {
      /**
       * `position` is the map/layer position from the state/GUI: lowest position <=> highest visibility
       * `index` is the position inside the Esri layer array. It's inverse to the position from the state/GUI: the lowest index <=> lowest
       * visibility. Additionally, there is a number of default layers that must always keep the highest visibility (e.g. highlight layer)
       * independent from the state/GUI layers.
       */
      const previousIndex = esriLayer.sublayers.length - 1 - previousPosition;
      const currentIndex = esriLayer.sublayers.length - 1 - currentPosition;

      const layer = esriLayer.sublayers.getItemAt(previousIndex);
      if (layer) {
        esriLayer.sublayers.reorder(layer, currentIndex);
      }
    }
  }

  public zoomToPoint(point: PointWithSrs, scale: number): Promise<void> {
    return this.getMapView().goTo({
      center: this.createGeoReferencedPoint(point),
      scale: scale,
    });
  }

  public zoomToExtent(
    geometry: GeometryWithSrs,
    expandFactor: number = 1.075,
    duration?: number,
    scaleRange?: FeatureInfoScaleRange,
  ): Promise<void> {
    if (scaleRange && scaleRange.minScale > scaleRange.maxScale) {
      return Promise.resolve();
    }

    const bounds = calculateBoundingBox(geometry);
    if (!bounds) {
      return Promise.resolve();
    }

    const view = this.getMapView();

    if (geometry.type === 'GeometryCollection') {
      const {minX, maxX, minY, maxY} = bounds;
      if (minX === maxX && minY === maxY) {
        return this.zoomToExtent({type: 'Point', coordinates: [minX, minY], srs: geometry.srs}, expandFactor, duration);
      }
      const extent = new Extent({xmin: minX, xmax: maxX, ymin: minY, ymax: maxY, spatialReference: {wkid: geometry.srs}});
      return view.goTo(extent.expand(expandFactor), {duration}) as never;
    }

    const esriGeometry = this.geoJSONMapperService.fromGeoJSONToEsri(geometry);

    if (esriGeometry instanceof Point) {
      return view.goTo(
        {
          center: esriGeometry,
          scale: getVisibleFeatureInfoScale(DEFAULT_POINT_ZOOM_EXTENT_SCALE, scaleRange),
        },
        {duration},
      );
    }

    if (hasNonNullishProperty(esriGeometry, 'extent')) {
      const extent = esriGeometry.extent.clone().expand(expandFactor);

      if (!scaleRange) {
        return view.goTo(extent, {duration});
      }

      const projectedExtent = extent.spatialReference.equals(view.spatialReference) ? extent : this.transformationService.transform(extent);
      const padding = view.padding ?? NO_VIEW_PADDING;
      const width = Math.max(1, view.width - padding.left - padding.right);
      const height = Math.max(1, view.height - padding.top - padding.bottom);
      const angle = (view.rotation * Math.PI) / 180;
      const cos = Math.abs(Math.cos(angle));
      const sin = Math.abs(Math.sin(angle));
      const resolution = Math.max(
        (projectedExtent.width * cos + projectedExtent.height * sin) / width,
        (projectedExtent.width * sin + projectedExtent.height * cos) / height,
      );
      const targetScale = resolution * (view.scale / view.resolution);

      if (!isInFeatureInfoScaleRange(targetScale, scaleRange)) {
        return view.goTo({center: projectedExtent.center, scale: getVisibleFeatureInfoScale(targetScale, scaleRange)}, {duration});
      }

      return view.goTo(extent, {duration});
    }

    throw new ZoomExtentMissing();
  }

  public getFeatureInfoScaleRange(source: FeatureHighlightSource): FeatureInfoScaleRange | undefined {
    return this.resolveFeatureInfoLayer(source)?.scaleRange;
  }

  public observeFeatureInfoLayerVisibility(source: FeatureHighlightSource): Observable<boolean> {
    // Highlight from the oereb extract is always visible.
    if (source.sourceType === 'oereb_extract') {
      return of(true);
    }

    return this.store.select(selectAllItems).pipe(
      switchMap(
        (items) =>
          new Observable<boolean>((subscriber) => {
            const handle = reactiveUtils.watch(
              () => {
                const resolved = this.resolveFeatureInfoLayer(source, items);
                const view = this.esriMapViewService.mapView();
                if (!resolved || !view) {
                  return false;
                }
                const {mapItem, mapLayer, wmsLayer, ancestors, scaleRange} = resolved;
                return (
                  mapItem.visible &&
                  mapItem.opacity > 0 &&
                  mapLayer.visible &&
                  wmsLayer.visible &&
                  wmsLayer.opacity > 0 &&
                  ancestors.every((layer) => layer.visible) &&
                  isAboveMinFeatureInfoScaleRange(view.scale, scaleRange)
                );
              },
              (visible) => subscriber.next(visible),
              {initial: true, sync: true},
            );
            return () => handle.remove();
          }),
      ),
      distinctUntilChanged(),
    );
  }

  private resolveFeatureInfoLayer(source: FeatureHighlightSource, items: ActiveMapItem[] = this.activeMapItems()) {
    if (source.sourceType === 'oereb_extract') {
      return undefined;
    }

    const mapItem = items.find((item) => item.id === source.mapItemId);
    if (!(mapItem instanceof Gb2WmsActiveMapItem)) {
      return undefined;
    }
    const mapLayer = mapItem.settings.layers.find((layer) => layer.layer === source.layerName);
    const wmsLayer = this.esriMapViewService.findEsriLayer(source.mapItemId);
    if (!mapLayer || !(wmsLayer instanceof WMSLayer) || wmsLayer.loadStatus !== 'loaded') {
      return undefined;
    }
    const findAncestors = (
      parent: WMSSublayer | WMSLayer,
      ancestors: (WMSSublayer | WMSLayer)[],
    ): (WMSSublayer | WMSLayer)[] | undefined => {
      // Traverse the displayed tree; parent references may lag behind collection changes.
      for (const child of parent.sublayers ?? []) {
        const path = [...ancestors, child];
        if (child.name === source.layerName) {
          return path;
        }
        const match = findAncestors(child, path);
        if (match) {
          return match;
        }
      }
      return undefined;
    };
    const ancestors = findAncestors(wmsLayer, [wmsLayer]);
    if (!ancestors) {
      return undefined;
    }
    // Explicitly configured WMS sublayers can retain zero limits. The API layer range
    // also reflects the server's rendering limits. Catalog topic.minScale does not govern rendering.
    const scaleRange = intersectFeatureInfoScaleRanges([
      {minScale: mapLayer.minScale, maxScale: mapLayer.maxScale},
      ...ancestors.map((layer) => ({minScale: layer.maxScale, maxScale: layer.minScale})),
    ]);
    if (scaleRange.minScale > scaleRange.maxScale) {
      return undefined;
    }
    return {mapItem, mapLayer, wmsLayer, ancestors, scaleRange};
  }

  public addGeometryToInternalDrawingLayer(geometry: GeometryWithSrs, drawingLayer: InternalDrawingLayer, id?: string) {
    const symbolization = this.esriSymbolizationService.createSymbolizationForDrawingLayer(geometry, drawingLayer);
    const esriGeometry = this.geoJSONMapperService.fromGeoJSONToEsri(geometry);
    this.addEsriGeometryToDrawingLayer(esriGeometry, symbolization, drawingLayer, id);
  }

  public clearInternalDrawingLayer(internalDrawingLayer: InternalDrawingLayer) {
    const layer = this.getInternalDrawingLayer(internalDrawingLayer);
    if (layer) {
      (layer as GraphicsLayer).removeAll();
    }
  }

  public getInternalDrawingLayer(internalDrawingLayer: InternalDrawingLayer) {
    return this.esriMapViewService.findEsriLayer(this.createInternalLayerId(internalDrawingLayer));
  }

  public getInternalDrawingLayerGraphics(drawingLayer: InternalDrawingLayer): Gb3StyledInternalDrawingRepresentation[] {
    let graphics: Gb3StyledInternalDrawingRepresentation[] = [];
    const internalLayer = this.getInternalDrawingLayer(drawingLayer);
    if (internalLayer) {
      graphics = (internalLayer as GraphicsLayer).graphics
        .toArray()
        .map((g) => EsriGraphicToInternalDrawingRepresentationUtils.convert(g, 2056, InternalDrawingLayer.SearchResultHighlight));
    }

    return graphics;
  }

  public getToolService(): ToolService {
    return this.esriToolService;
  }

  public async startDrawPrintPreview(extentWidth: number, extentHeight: number, rotation: number): Promise<void> {
    // listen to any map center changes and redraw the print preview area to keep it in the center of the map
    // the old print preview handle gets removed automatically using a subscription that listens to the value changes and removes old
    // handlers
    this.printPreviewHandle.set(
      reactiveUtils.watch(
        () => [this.getMapView().center.x, this.getMapView().center.y],
        ([x, y]) => {
          // redraw the print preview area if either the x or the y coordinate of the map center changes so that it is always in the center
          this.handlePrintPreview({x, y}, extentWidth, extentHeight, rotation);
        },
      ),
    );

    // draw the new geometry once as it is entirely possible that the map center didn't change yet and then zoom to the geometry.
    const geometryWithSrs: PolygonWithSrs = this.handlePrintPreview(this.getMapView().center, extentWidth, extentHeight, rotation);
    await this.zoomToExtent(
      geometryWithSrs,
      this.configService.mapAnimationConfig.zoom.expandFactor,
      this.configService.mapAnimationConfig.zoom.duration,
    );
  }

  public stopDrawPrintPreview() {
    this.printPreviewHandle.set(null);
    this.clearInternalDrawingLayer(InternalDrawingLayer.PrintPreview);
  }

  public setRotationAngle(rotation: number) {
    this.getMapView().rotation = rotation;
  }

  public cancelEditMode() {
    if (this.isEditModeActive()) {
      this.isEditModeActive.set(false);
      this.esriToolService.cancelTool();
    }
  }

  private createWmsLayer(
    id: string,
    title: string,
    url: string,
    visible: boolean,
    opacity: number,
    layers: ExternalWmsLayer[],
    imageFormat: WMSLayerFormatType | undefined,
  ): WMSLayer {
    const esriLayer = new WMSLayer({
      id: id,
      title: title,
      url: url,
      visible: visible,
      opacity: opacity,
      imageFormat: imageFormat,
      sublayers: layers
        .map((layer): WMSSublayerProperties => {
          return {
            id: layer.id,
            name: layer.name,
            title: layer.title,
            visible: layer.visible,
          };
        })
        .reverse(), // reverse the order of the sublayers because the order in the GB3 interfaces (Topic, ActiveMapItem) is inverted to the
      // order of the WMS specifications
    });
    return esriLayer;
  }

  private addLayer(esriLayer: Layer, position: number) {
    if (this.esriMapViewService.findEsriLayer(esriLayer.id)) {
      return;
    }
    this.attachLayerListeners(esriLayer);
    /**
     * `position` is the map/layer position from the state/GUI: lowest position <=> highest visibility
     * `index` is the position inside the Esri layer array. It's inverse to the position from the state/GUI: the lowest index <=> lowest
     * visibility Additionally, there is a number of default layers that must always keep the highest visibility (e.g. highlight layer)
     * independent from the state/GUI layers.
     */
    const index = this.getIndexForPosition(position);
    this.getMapView().map?.add(esriLayer, index);
  }

  private addEsriGeometryToDrawingLayer(
    esriGeometry: GeometryUnion,
    esriSymbolization: SymbolUnion,
    internalDrawingLayer: InternalDrawingLayer,
    id?: string,
  ) {
    const graphicItem = new Graphic({
      geometry: esriGeometry,
      symbol: esriSymbolization,
      attributes: {[MapConstants.DRAWING_IDENTIFIER]: id},
    });
    const targetLayer = this.getInternalDrawingLayer(internalDrawingLayer);
    if (targetLayer) {
      (targetLayer as GraphicsLayer).add(graphicItem);
    }
  }

  private handlePrintPreview(
    center: {
      x: number;
      y: number;
    },
    extentWidth: number,
    extentHeight: number,
    rotation: number,
  ): PolygonWithSrs {
    const printPreviewArea = PrintUtils.createPrintPreviewArea(center, extentWidth, extentHeight);
    const symbolization = this.esriSymbolizationService.createSymbolizationForDrawingLayer(
      printPreviewArea,
      InternalDrawingLayer.PrintPreview,
    );
    const esriGeometry = this.geoJSONMapperService.fromGeoJSONToEsri(printPreviewArea);

    // create a transformation object and apply the negative rotation since esri rotates counter-clockwise
    const transformation = new Transformation();
    transformation.rotate(-rotation, center.x, center.y);
    const rotatedEsriGeometry = affineTransformOperator.execute(esriGeometry, transformation);

    this.clearInternalDrawingLayer(InternalDrawingLayer.PrintPreview);
    this.addEsriGeometryToDrawingLayer(rotatedEsriGeometry, symbolization, InternalDrawingLayer.PrintPreview);
    return printPreviewArea;
  }

  /**
   * `position` is the map/layer position from the state/GUI: lowest position <=> highest visibility
   * `index` is the position inside the Esri layer array. It's inverse to the position from the state/GUI: the lowest index <=> lowest
   * visibility Additionally, there is a number of default layers that must always keep the highest visibility (e.g. highlight layer)
   * independent from the state/GUI layers.
   */
  private getIndexForPosition(position: number) {
    return this.getNumberOfNonDrawingLayers() - position;
  }

  private initDrawingLayers() {
    Object.values(InternalDrawingLayer).forEach((drawingLayer) => {
      const graphicsLayer = new GraphicsLayer({
        id: this.createInternalLayerId(drawingLayer),
      });

      this.getMapView().map?.add(graphicsLayer);
    });
  }

  private createInternalLayerId(internalDrawingLayer: InternalDrawingLayer): string {
    return `${this.configService.mapConfig.internalLayerPrefix}${internalDrawingLayer}`;
  }

  /**
   * Returns the number of layers without counting DrawingLayers. Used whenever user-provided layers are dealt with in order to exclude the
   * fixed internal DrawingLayers.
   * @private
   */
  private getNumberOfNonDrawingLayers(): number {
    const map = this.getMapView().map;
    if (!map) {
      return 0;
    }

    return map.layers.length - this.numberOfDrawingLayers;
  }

  private createGeoReferencedPoint({coordinates, srs}: PointWithSrs): Point {
    return new Point({spatialReference: {wkid: srs}, x: coordinates[0], y: coordinates[1]});
  }

  private setEsriTimeSliderExtent(timeExtent: TimeExtent, mapItem: Gb2WmsActiveMapItem, esriLayer: Layer, refresh = true) {
    if (esriLayer instanceof WMSLayer && mapItem.settings.timeSliderConfiguration) {
      switch (mapItem.settings.timeSliderConfiguration.sourceType) {
        case 'parameter':
          if (this.applyTimeSliderCustomParameters(esriLayer, timeExtent, mapItem.settings.timeSliderConfiguration) && refresh) {
            esriLayer.refresh();
          }
          break;
        case 'layer':
          if (this.synchronizeTimeSliderLayers(esriLayer, timeExtent, mapItem) && refresh) {
            esriLayer.refresh();
          }
          break;
      }
    }
  }

  private setEsriAttributeFilters(attributeFilterParameters: WmsFilterValue[], esriLayer: Layer, refresh = true) {
    if (esriLayer instanceof WMSLayer) {
      const parameters = Object.fromEntries(attributeFilterParameters.map(({name, value}) => [name, value]));
      if (this.updateWmsCustomParameters(esriLayer, parameters) && refresh) {
        esriLayer.refresh();
      }
    }
  }

  /**
   * Applies the time slider extent to the given layer by using custom WMS parameters.
   *
   * @remarks
   * Those parameters are defined in the corresponding time slider configuration sent by the source server.
   */
  private applyTimeSliderCustomParameters(
    esriLayer: WMSLayer,
    timeSliderExtent: TimeExtent,
    timeSliderConfiguration: TimeSliderConfiguration,
  ) {
    const timeSliderParameterSource = timeSliderConfiguration.source as TimeSliderParameterSource;
    const dateFormat = timeSliderConfiguration.dateFormat;

    return this.updateWmsCustomParameters(esriLayer, {
      [timeSliderParameterSource.startRangeParameter]: this.timeService.getDateAsFormattedString(timeSliderExtent.start, dateFormat),
      [timeSliderParameterSource.endRangeParameter]: this.timeService.getDateAsFormattedString(timeSliderExtent.end, dateFormat),
    });
  }

  private updateWmsCustomParameters(esriLayer: WMSLayer, parameters: Record<string, string>): boolean {
    const current = esriLayer.customLayerParameters ?? {};
    if (Object.entries(parameters).every(([name, value]) => current[name] === value)) {
      return false;
    }

    esriLayer.customLayerParameters = {...current, ...parameters};
    return true;
  }

  /**
   * Applies the time slider extent to the given layer by adding/removing the corresponding WMS sub-layers.
   *
   * @remarks
   * Each time slider sub-layer corresponds to a time duration. The time slider is controlling the currently
   * visible data by adding/removing the corresponding sub-layers. However, there are other sub-layers in addition to
   * the time slider specific sub-layers which should not be modified in any way.
   * Therefore, first all time slider specific sub-layers are filtered. And from those only the ones which have a date inside the current
   * time extent are selected to be visible.
   */
  private synchronizeTimeSliderLayers(esriLayer: WMSLayer, timeSliderExtent: TimeExtent, mapItem: Gb2WmsActiveMapItem): boolean {
    if (!mapItem.settings.timeSliderConfiguration) {
      return false;
    }

    const timeSliderConfig = mapItem.settings.timeSliderConfiguration;
    const timeSliderLayerSource = timeSliderConfig.source as TimeSliderLayerSource;
    const timeSliderLayerNames = new Set(timeSliderLayerSource.layers.map((layer) => layer.layerName));
    const visibleTimeSliderLayers = mapItem.settings.layers
      .filter((layer) => this.timeSliderService.isLayerVisible(layer, timeSliderConfig, timeSliderExtent) === true)
      .reverse();
    const current = esriLayer.sublayers.toArray();
    const unchanged = current.filter((sublayer) => !timeSliderLayerNames.has(sublayer.name));
    const matches = (sublayer: WMSSublayer | undefined, layer: (typeof visibleTimeSliderLayers)[number]) =>
      sublayer?.id === layer.id && sublayer.name === layer.layer && sublayer.title === layer.title && sublayer.visible === true;

    if (
      current.length === unchanged.length + visibleTimeSliderLayers.length &&
      unchanged.every((sublayer, index) => current[index] === sublayer) &&
      visibleTimeSliderLayers.every((layer, index) => matches(current[unchanged.length + index], layer))
    ) {
      return false;
    }

    // Preserve the existing order and non-time layers. Reuse matching time layers when possible.
    const available = current.filter((sublayer) => timeSliderLayerNames.has(sublayer.name));
    const esriSublayers = esriLayer.sublayers.filter((sublayer) => !timeSliderLayerNames.has(sublayer.name));
    esriSublayers.addMany(
      visibleTimeSliderLayers.map((layer) => {
        const index = available.findIndex((sublayer) => matches(sublayer, layer));
        return index >= 0
          ? available.splice(index, 1)[0]
          : new WMSSublayer({
              id: layer.id,
              name: layer.layer,
              title: layer.title,
              visible: true,
            } as WMSSublayerProperties);
      }),
    );
    esriLayer.sublayers = esriSublayers;
    return true;
  }

  private createMap(initialBasemapId: string): EsriMap {
    const baseMap = this.basemapConfigService.availableBasemaps.find((item) => item.id === initialBasemapId);
    return new EsriMap({
      basemap: new Basemap({
        baseLayers: baseMap ? this.createBasemapLayers(baseMap) : [],
      }),
    });
  }

  private createBasemapLayers(baseMap: BasemapDefinition): Layer[] {
    switch (baseMap.type) {
      case 'wms': {
        const layers: Layer[] = [];
        if (baseMap.wmtsBackground) {
          layers.push(
            new WMTSLayer({
              id: `${baseMap.id}-wmts-background`,
              url: baseMap.wmtsBackground.url,
              activeLayer: {id: baseMap.wmtsBackground.activeLayer.id},
              visible: true,
            }),
          );
        }
        if (baseMap.url) {
          layers.push(
            new WMSLayer({
              id: baseMap.id,
              url: baseMap.url,
              title: baseMap.title,
              spatialReference: new SpatialReference({wkid: baseMap.srsId}),
              sublayers: baseMap.layers.map((basemapLayer) => ({name: basemapLayer.name})),
              visible: true,
              imageFormat: this.wmsImageFormatMimeType,
            }),
          );
        }
        return layers;
      }
      case 'blank':
        return [
          new FeatureLayer({
            id: baseMap.id,
            geometryType: 'point', // a feature layer needs a geometry and 'point' is the simplest one
            objectIdField: 'ObjectID', // a feature layer needs this property even if its never used
            title: baseMap.title,
            source: [], // empty source as this is a blank basemap
            spatialReference: new SpatialReference({wkid: this.configService.mapConfig.defaultMapConfig.srsId}),
            visible: true,
            copyright: DEFAULT_COPYRIGHT,
          }),
        ];
    }
  }

  private setMapView(
    mapInstance: EsriMap,
    center: {
      x: number;
      y: number;
    },
    srsId: number,
    scaleSettings: {
      scale: number;
      minScale: number;
      maxScale: number;
    },
    container: HTMLDivElement,
  ) {
    const spatialReference = new SpatialReference({wkid: srsId});
    const mapView = new MapView({
      container,
      map: mapInstance,
      scale: scaleSettings.scale,
      center: new Point({x: center.x, y: center.y, spatialReference}),
      constraints: {
        snapToZoom: false,
        minScale: scaleSettings.minScale,
        maxScale: scaleSettings.maxScale,
        lods: TileInfo.create({
          /**
           * This number seems to be required for Esri to generate enough ZoomLevels to also include 1:1. Setting it to anything below 32
           * will lead to an inversion of levels, only allowing for zooming from 1:1500000 to 1:VERYLARGENUMBER.
           *
           * See https://developers.arcgis.com/javascript/latest/api-reference/esri-layers-support-TileInfo.html#create
           *
           * Note that increasing this number will not add anything more; the minimum scale will still be calculated at an approximation of
           * MAPCONSTANTS.minScale.
           */
          numLODs: 32,
          spatialReference,
        }).lods,
      },
      spatialReference,
      popupEnabled: false,
      padding: this.viewPadding() ?? NO_VIEW_PADDING,
    });

    // Removes the extra default zoom buttons.
    mapView.ui.remove('zoom');

    this.esriMapViewService.mapView.set(mapView);
  }

  private updateReferenceDistance() {
    const referenceDistanceInMeters = this.calculateReferenceDistanceInMeters();
    this.store.dispatch(MapConfigActions.setReferenceDistance({referenceDistanceInMeters}));
  }

  private attachMapViewListeners() {
    const view = this.getMapView();
    const lifetime = new AbortController();
    this.viewLifetime = lifetime;
    view.addHandles(
      reactiveUtils.when(
        () => view.stationary,
        () => this.updateMapConfig(),
      ),
    );

    // ensure that the reference distance is calculated after the map is ready, since the scale listener only fires after the first change
    void reactiveUtils
      .whenOnce(() => view.ready, lifetime.signal)
      .then(() => {
        if (!lifetime.signal.aborted) this.updateReferenceDistance();
      })
      .catch((error: unknown) => {
        if (!lifetime.signal.aborted) this.errorHandler.handleError(error);
      });
    view.addHandles(
      reactiveUtils.watch(
        () => view.scale,
        () => this.updateReferenceDistance(),
      ),
    );

    view.addHandles(
      reactiveUtils.on(
        () => view,
        'click',
        async (event: ClickEvent) => {
          // Tool handles all clicks, and as long as a tool is active, but hasn't fully initialized yet, we don't want any interaction on the map.
          if (this.isToolActive()) {
            return;
          }

          if (event.button === EsriMouseButtonType.LeftClick) {
            const {x, y} = this.transformationService.transform(event.mapPoint);
            if (this.isEditModeActive()) {
              this.isEditModeActive.set(false);
            } else {
              this.dispatchFeatureInfoRequest(x, y, Math.round(this.getMapView().scale));
            }
          } else if (event.button === EsriMouseButtonType.RightClick) {
            const map = this.getMapView().map;
            if (!map) {
              return;
            }
            const layersToTest = map.layers.filter((layer) => this.configService.mapConfig.editableLayerIds.includes(layer.id)).toArray();
            const {results} = await this.getMapView().hitTest(event, {include: layersToTest});
            if (lifetime.signal.aborted) return;
            const selectedFeature = HitTestSelectionUtils.selectFeatureFromHitTestResult(results as GraphicHit[]);
            if (selectedFeature) {
              this.isEditModeActive.set(true);
              this.esriToolService.editDrawing(selectedFeature);
            }
          }
        },
      ),
    );

    view.addHandles(
      reactiveUtils.watch(
        () => view.rotation,
        (rotation) => {
          this.dispatchRotationEvent(rotation);
        },
      ),
    );

    // Projection loading completes independently of the SDK's reactive properties.
    void Promise.all([reactiveUtils.whenOnce(() => view.ready, lifetime.signal), this.transformationService.projectionOperatorReady])
      .then(() => {
        if (lifetime.signal.aborted) return;
        const {effectiveMaxScale, effectiveMinScale, effectiveMaxZoom, effectiveMinZoom} = view.constraints;

        this.effectiveMaxZoom = effectiveMaxZoom!;
        this.effectiveMinZoom = effectiveMinZoom!;
        this.effectiveMinScale = effectiveMinScale!;

        this.store.dispatch(
          MapConfigActions.setReady({
            calculatedMinScale: effectiveMinScale!,
            calculatedMaxScale: effectiveMaxScale!,
          }),
        );
      })
      .catch((error: unknown) => {
        if (!lifetime.signal.aborted) this.errorHandler.handleError(error);
      });

    view.addHandles(
      reactiveUtils.on(
        () => view,
        'layerview-create',
        (event: LayerViewCreateEvent) => {
          this.attachLayerViewListeners(event.layerView);
        },
      ),
    );
  }

  private attachLayerListeners(esriLayer: Layer) {
    // watch and initialize the loading state by observing the 'loadStatus' property
    esriLayer.addHandles(
      reactiveUtils.watch(
        () => esriLayer.loadStatus,
        (loadStatus) => {
          this.updateLoadingState(loadStatus, esriLayer.id);
        },
      ),
    );
    this.updateLoadingState(esriLayer.loadStatus, esriLayer.id);
  }

  private attachLayerViewListeners(esriLayerView: LayerView) {
    // watch and initialize the view process state by observing the 'updating' property
    esriLayerView.addHandles(
      reactiveUtils.watch(
        () => esriLayerView.updating,
        (updating) => {
          this.updateViewProcessState(updating, esriLayerView.layer?.id);
        },
      ),
    );
    this.updateViewProcessState(esriLayerView.updating, esriLayerView.layer?.id);
  }

  private updateLoadingState(loadStatus: EsriLoadStatus | undefined, id: string) {
    const loadingState = this.transformLoadStatusToLoadingState(loadStatus);
    this.store.dispatch(ActiveMapItemActions.setLoadingState({loadingState: loadingState, id: id}));
  }

  private updateViewProcessState(updating: boolean | undefined, id: string | undefined) {
    if (id !== undefined) {
      const viewProcessState: ViewProcessState = this.transformUpdatingToViewProcessState(updating);
      this.store.dispatch(ActiveMapItemActions.setViewProcessState({viewProcessState: viewProcessState, id: id}));
    }
  }

  private transformLoadStatusToLoadingState(loadStatus: EsriLoadStatus | undefined): LoadingState {
    if (loadStatus === undefined) {
      return undefined;
    }
    switch (loadStatus) {
      case 'not-loaded':
        return undefined;
      case 'failed':
        return 'error';
      case 'loading':
        return 'loading';
      case 'loaded':
        return 'loaded';
    }
  }

  private transformUpdatingToViewProcessState(updating: boolean | undefined): ViewProcessState {
    if (updating === undefined) {
      return undefined;
    }
    return updating ? 'updating' : 'completed';
  }

  private dispatchFeatureInfoRequest(x: number, y: number, scale: number) {
    this.store.dispatch(MapConfigActions.handleMapClick({x, y, scale}));
  }

  private dispatchRotationEvent(rotation: number) {
    this.store.dispatch(MapConfigActions.handleMapRotation({rotation}));
  }

  private updateMapConfig() {
    if (!this.transformationService.projectionOperatorLoaded) {
      return;
    }

    const {center, scale} = this.getMapView();
    const {x, y} = this.transformationService.transform(center);
    this.store.dispatch(MapConfigActions.setMapExtent({x, y, scale}));
  }

  /**
   * Calculates the reference distance in meters for the scale bar. What we do is that we calculate the distance between two pixel
   * coordinates which have the same y coordinate (half of the screen height) and as x use 0 and the reference width. This way, we get a
   * distance which is known, which can be used by the scale bar to calculate its width.
   */
  private calculateReferenceDistanceInMeters(): number {
    const screenHeight = this.getMapView().height / 2;
    const pointA = this.getMapView().toMap({x: 0, y: screenHeight});
    const pointB = this.getMapView().toMap({x: MapConstants.MAX_SCALE_BAR_WIDTH_PX, y: screenHeight});

    return distanceOperator.execute(pointA, pointB, {unit: 'meters'});
  }

  private switchBasemap(basemapId: string) {
    const baseLayers = this.getMapView().map?.basemap?.baseLayers;
    if (!baseLayers) {
      return;
    }

    const baseMap = this.basemapConfigService.availableBasemaps.find((item) => item.id === basemapId);
    let hasLayers = false;
    baseLayers.forEach((layer) => {
      layer.visible =
        layer.id === basemapId || (baseMap?.type === 'wms' && !!baseMap.wmtsBackground && layer.id === `${baseMap.id}-wmts-background`);
      hasLayers ||= layer.visible;
    });

    if (!hasLayers && baseMap) {
      // Keep previously selected layers in this MapView so revisiting a basemap reuses its loaded resources.
      baseLayers.addMany(this.createBasemapLayers(baseMap));
    }
  }

  private getWmsOverrideInterceptor(accessToken?: string): RequestInterceptor {
    const wmsOverrideUrl = this.configService.overridesConfig.overrideWmsUrl;
    const {gb2Wms, gb2WmsCapabilities} = this.configService.apiConfig;
    return wmsAuthAndUrlOverrideInterceptorFactory([gb2Wms.baseUrl, gb2WmsCapabilities.baseUrl], wmsOverrideUrl, accessToken);
  }
}
