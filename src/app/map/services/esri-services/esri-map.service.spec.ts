import {ErrorHandler} from '@angular/core';
import {EsriStylesLoaderService} from './esri-styles-loader.service';
import {TestBed} from '@angular/core/testing';
import {EsriMapService} from './esri-map.service';
import {TransformationService} from './transformation.service';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {EsriMapMock} from '../../../testing/map-testing/esri-map.mock';
import {AuthModule} from '../../../auth/auth.module';
import {AuthService} from '../../../auth/auth.service';
import {DrawingLayerPrefix, InternalDrawingLayer, UserDrawingLayer} from '../../../shared/enums/drawing-layer.enum';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import {Gb2WmsActiveMapItem} from '../../models/implementations/gb2-wms.model';
import {EsriMapViewService} from './esri-map-view.service';
import {EsriToolService} from './tool-service/esri-tool.service';
import {createDrawingMapItemMock, createGb2WmsMapItemMock} from '../../../testing/map-testing/active-map-item-test.utils';
import {FilterConfiguration} from '../../../shared/interfaces/topic.interface';
import {selectActiveBasemapId, selectMapConfigState} from 'src/app/state/map/reducers/map-config.reducer';
import {selectActiveTool} from 'src/app/state/map/reducers/tool.reducer';
import {selectAllItems} from 'src/app/state/map/selectors/active-map-items.selector';
import {selectDrawings} from 'src/app/state/map/reducers/drawing.reducer';
import WMSLayer from '@arcgis/core/layers/WMSLayer';
import WMTSLayer from '@arcgis/core/layers/WMTSLayer';
import Layer from '@arcgis/core/layers/Layer';
import {defaultMapConfig} from 'src/app/shared/configs/map.config';
import {DrawingActiveMapItem} from '../../models/implementations/drawing.model';
import {Gb3StyledInternalDrawingRepresentation} from 'src/app/shared/interfaces/internal-drawing-representation.interface';
import {GeometryWithSrs, HasSrs} from 'src/app/shared/interfaces/geojson-types-with-srs.interface';
import {Point} from 'geojson';
import {MapConfigActions} from 'src/app/state/map/actions/map-config.actions';
import Graphic from '@arcgis/core/Graphic';
import MapView from '@arcgis/core/views/MapView';
import {ActiveMapItem} from '../../models/active-map-item.model';
import {InitialMapExtentService} from '../initial-map-extent.service';
import EsriPoint from '@arcgis/core/geometry/Point';
import SpatialReference from '@arcgis/core/geometry/SpatialReference';
import WMSSublayer from '@arcgis/core/layers/support/WMSSublayer';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils';
import {Map as TopicMap} from '../../../shared/interfaces/topic.interface';
import Extent from '@arcgis/core/geometry/Extent';
import {ClickEvent} from '@arcgis/core/views/input/types';
import {HitTestSelectionUtils} from './utils/hit-test-selection.utils';
import {ResourceHandle} from '@arcgis/core/core/Handles';
import {EsriMouseButtonType} from './types/esri-mouse-button-type.type';
import {ReactiveOnCallback} from '@arcgis/core/core/reactiveUtils';

function compareMapItemToEsriLayer(expectedMapItem: Gb2WmsActiveMapItem, actualEsriLayer: Layer) {
  expect(actualEsriLayer.id).toBe(expectedMapItem.id);
  expect(actualEsriLayer.opacity).toBe(expectedMapItem.opacity);
  expect(actualEsriLayer.title).toBe(expectedMapItem.title);
  expect(actualEsriLayer.visible).toBe(expectedMapItem.visible);

  const actualEsriWmsLayer = actualEsriLayer as WMSLayer;
  expect(actualEsriWmsLayer.url).toBe(expectedMapItem.settings.url);
  expect(actualEsriWmsLayer.sublayers.length).toBe(expectedMapItem.settings.layers.length);
  expectedMapItem.settings.layers.forEach((expectedLayer) => {
    const actualEsriSublayer = actualEsriWmsLayer.sublayers.find((sl) => sl.id === expectedLayer.id);
    expect(actualEsriSublayer).toBeDefined();
    expect(actualEsriSublayer!.name).toBe(expectedLayer.layer);
    expect(actualEsriSublayer!.title).toBe(expectedLayer.title);
    expect(actualEsriSublayer!.visible).toBe(expectedLayer.visible);
  });
}

const mockAuthService: Partial<AuthService> = {
  logout: vi.fn().mockReturnValue(void 0),
  getAccessToken: vi.fn().mockReturnValue(void 0),
  login: vi.fn().mockReturnValue(void 0),
};

const internalLayerPrefix = DrawingLayerPrefix.Internal;
const internalLayers = Object.values(InternalDrawingLayer).map(
  (drawingLayer) =>
    new GraphicsLayer({
      id: `${internalLayerPrefix}${drawingLayer}`,
    }),
);

/**
 * Helper function that wraps the expected number of layers with the fixed layers. This helps to test the logic that
 * there might be fixed layers that are not affected by any changes.
 * @param expectedNumber
 */
function getExpectedNumberOfLayersWithInternalLayers(expectedNumber: number): number {
  return internalLayers.length + expectedNumber;
}

describe('EsriMapService', () => {
  let service: EsriMapService;
  let mapMock: EsriMapMock;
  let toolServiceSpy: EsriToolService;
  let mapViewService: EsriMapViewService = new EsriMapViewService();
  let initialMapExtentService: InitialMapExtentService;
  let store: MockStore;
  let mapViewMock: MapView;

  beforeEach(() => {
    vi.spyOn(HitTestSelectionUtils, 'selectFeatureFromHitTestResult').mockReturnValue(new Graphic());

    TestBed.configureTestingModule({
      imports: [AuthModule],
      providers: [
        EsriToolService,
        provideMockStore({
          initialState: {
            activeMapItem: {
              items: [],
            },
          },
        }),
        {provide: AuthService, useValue: mockAuthService},
        {provide: EsriStylesLoaderService, useValue: {ensureLoaded: vi.fn().mockResolvedValue(undefined)}},
        {
          provide: EsriMapViewService,
          useValue: mapViewService,
        },
      ],
    });

    // mock the map view from Esri - otherwise any change to the layer list will create an error because the service call fails
    mapMock = new EsriMapMock(internalLayers);
    mapViewService = TestBed.inject(EsriMapViewService);
    mapViewMock = {
      map: mapMock,
      zoom: 0,
      scale: 0,
      center: new EsriPoint({x: -1, y: -1, spatialReference: new SpatialReference({wkid: 2056})}),
      hitTest: vi.fn(),
      destroy: vi.fn(),
    } as unknown as MapView;
    mapViewService.mapView.set(mapViewMock);
    store = TestBed.inject(MockStore);
    toolServiceSpy = EsriToolService.prototype;
    initialMapExtentService = TestBed.inject(InitialMapExtentService);
    vi.spyOn(toolServiceSpy, 'initializeMeasurement').mockImplementation(vi.fn());
    vi.spyOn(toolServiceSpy, 'addExistingDrawingsToLayer').mockImplementation(vi.fn());
    vi.spyOn(toolServiceSpy, 'cancelTool').mockImplementation(vi.fn());
  });

  it('should be created', () => {
    service = TestBed.inject(EsriMapService);
    expect(service).toBeTruthy();
    expect(service.getToolService()).toBe(TestBed.inject(EsriToolService));
  });

  it('does not create a view until CSS loads, and cancels when the container is removed', async () => {
    vi.useFakeTimers();
    let resolveCss!: () => void;
    const css = new Promise<void>((resolve) => (resolveCss = resolve));
    vi.spyOn(TestBed.inject(EsriStylesLoaderService), 'ensureLoaded').mockReturnValue(css);
    service = TestBed.inject(EsriMapService);
    service.assignMapElement(document.createElement('div'));
    await vi.runAllTimersAsync();
    expect(service.mapInitialized()).toBe(false);
    service.deInit();
    resolveCss();
    await vi.runAllTimersAsync();
    expect(service.mapInitialized()).toBe(false);
    expect(mapViewService.mapView()).toBeUndefined();
    vi.useRealTimers();
  });

  it('reports stylesheet failures without marking the map initialized', async () => {
    vi.useFakeTimers();
    const error = new Error('stylesheet unavailable');
    vi.spyOn(TestBed.inject(EsriStylesLoaderService), 'ensureLoaded').mockRejectedValue(error);
    const report = vi.spyOn(TestBed.inject(ErrorHandler), 'handleError').mockImplementation(vi.fn());
    service = TestBed.inject(EsriMapService);
    service.assignMapElement(document.createElement('div'));
    await vi.runAllTimersAsync();
    expect(report).toHaveBeenCalledWith(error);
    expect(service.mapInitialized()).toBe(false);
    vi.useRealTimers();
  });

  it('destroys the released MapView exactly once', () => {
    service = TestBed.inject(EsriMapService);
    service.deInit();
    expect(mapViewMock.destroy).toHaveBeenCalledOnce();
    expect(mapViewService.mapView()).toBeUndefined();
    service.deInit();
    expect(mapViewMock.destroy).toHaveBeenCalledOnce();
  });

  it('marks the map ready when projection loading completes after the view is ready', async () => {
    const transformation = TestBed.inject(TransformationService);
    let resolveProjection!: () => void;
    let projectionLoaded = false;
    const projectionReady = new Promise<void>((resolve) => {
      resolveProjection = resolve;
    });
    // Model the external SDK's asynchronous load independently of its reactive view state.
    Object.defineProperty(transformation, 'projectionOperatorLoaded', {
      configurable: true,
      get: () => projectionLoaded,
      set: () => undefined,
    });
    Object.defineProperty(transformation, 'projectionOperatorReady', {configurable: true, value: projectionReady});
    Object.assign(mapViewMock, {
      ready: true,
      addHandles: vi.fn(),
      constraints: {effectiveMaxScale: 100, effectiveMinScale: 10000, effectiveMaxZoom: 20, effectiveMinZoom: 1},
    });
    service = TestBed.inject(EsriMapService);
    const dispatch = vi.spyOn(store, 'dispatch');
    const instance = service as unknown as {attachMapViewListeners: () => void; updateReferenceDistance: () => void};
    const referenceDistance = vi.spyOn(instance, 'updateReferenceDistance').mockImplementation(() => undefined);
    const whenOnce = vi
      .spyOn(reactiveUtils, 'whenOnce')
      .mockImplementation(((predicate: () => unknown) =>
        predicate() ? Promise.resolve(true) : new Promise(() => undefined)) as typeof reactiveUtils.whenOnce);
    const ready = MapConfigActions.setReady({calculatedMinScale: 10000, calculatedMaxScale: 100});
    try {
      instance.attachMapViewListeners();
      await Promise.resolve();
      expect(dispatch).not.toHaveBeenCalledWith(ready);
      projectionLoaded = true;
      resolveProjection();
      await vi.waitFor(() => expect(dispatch).toHaveBeenCalledWith(ready), {timeout: 1000});
    } finally {
      service.deInit();
      whenOnce.mockRestore();
      referenceDistance.mockRestore();
    }
  });

  it('should init and deinit correctly', async () => {
    vi.useFakeTimers();

    store.overrideSelector(selectMapConfigState, {
      ...defaultMapConfig,
      isMapServiceInitialized: false,
      center: {
        x: 1408,
        y: 1337,
      },
      scale: 12,
      rotation: 34,
      srsId: 2056,
      ready: true,
    });
    store.refreshState();

    await vi.runAllTimersAsync();

    const dispatchSpy = vi.spyOn(store, 'dispatch');

    service = TestBed.inject(EsriMapService);
    service.assignMapElement(document.createElement('div'));

    await vi.runAllTimersAsync();

    expect(service.mapContainerElement()).not.toBeNull();
    expect(service.mapInitialized()).toBeTruthy();
    expect(mapViewService.mapView()).toBeTruthy();

    service.deInit();

    await vi.runAllTimersAsync();

    expect(dispatchSpy).toHaveBeenCalledWith(MapConfigActions.markMapServiceAsDeinitialized());
    expect(service.mapContainerElement()).toBeNull();
    expect(service.mapInitialized()).toBeFalsy();
    expect(mapViewService.mapView()).toBeUndefined();
  });

  it('should initialize the map with config and add drawings on init', async () => {
    vi.useFakeTimers();

    const mockUserDrawing: Gb3StyledInternalDrawingRepresentation = {
      source: UserDrawingLayer.Drawings,
      geometry: {
        type: 'Point',
        coordinates: [1, 2],
        srs: 2056,
      } as Point & HasSrs,
      type: 'Feature',
      properties: {
        style: {
          type: 'point',
          strokeColor: '#ff6600',
          strokeOpacity: 1,
          strokeWidth: 12,
          fillColor: '#ff6600',
          fillOpacity: 0.5,
          pointRadius: 34,
        },
        // eslint-disable-next-line @typescript-eslint/naming-convention
        __id: '',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        __belongsTo: undefined,
        // eslint-disable-next-line @typescript-eslint/naming-convention
        __tool: 'point',
      },
    };

    const mockSearchHighlightDrawing = {
      ...mockUserDrawing,
      source: InternalDrawingLayer.FeatureHighlight,
    };

    const mockDrawings: Gb3StyledInternalDrawingRepresentation[] = [mockUserDrawing, mockSearchHighlightDrawing];

    store.overrideSelector(selectDrawings, mockDrawings);
    store.overrideSelector(selectActiveTool, 'draw-point');
    store.overrideSelector(selectMapConfigState, {
      ...defaultMapConfig,
      isMapServiceInitialized: false,
      center: {
        x: 1408,
        y: 1337,
      },
      scale: 12,
      rotation: 34,
      srsId: 2056,
      ready: true,
    });
    store.overrideSelector(selectAllItems, [
      new DrawingActiveMapItem('some-item', DrawingLayerPrefix.Drawing, UserDrawingLayer.Drawings, true, 1),
    ]);
    store.refreshState();
    service = TestBed.inject(EsriMapService);
    service.assignMapElement(document.createElement('div'));

    const dispatchSpy = vi.spyOn(store, 'dispatch');

    await vi.runAllTimersAsync();

    expect(service.getMapView().scale).toBe(12);
    expect(service.getMapView().center.x).toBe(1408);
    expect(service.getMapView().center.y).toBe(1337);
    expect(toolServiceSpy.addExistingDrawingsToLayer).toHaveBeenCalledWith([mockUserDrawing], UserDrawingLayer.Drawings);
    expect(dispatchSpy).toHaveBeenCalledWith(MapConfigActions.markMapServiceAsInitialized());

    vi.useRealTimers();
  });

  it('does not add a WMS layer for a basemap with an empty URL', async () => {
    vi.useFakeTimers();
    store.overrideSelector(selectMapConfigState, {
      ...defaultMapConfig,
      isMapServiceInitialized: false,
      activeBasemapId: 'arewildbackgroundzh',
      ready: true,
    });
    store.refreshState();
    service = TestBed.inject(EsriMapService);
    service.assignMapElement(document.createElement('div'));

    await vi.runAllTimersAsync();

    const baseLayers = service.getMapView().map?.basemap?.baseLayers;
    expect(baseLayers?.find((layer) => layer.id === 'arewildbackgroundzh')).toBeUndefined();
    expect(baseLayers?.find((layer) => layer.id === 'arewildbackgroundzh-wmts-background')).toBeInstanceOf(WMTSLayer);
    vi.useRealTimers();
  });

  it('creates and switches a WMTS-backed basemap with its WMS overlay', async () => {
    vi.useFakeTimers();
    store.overrideSelector(selectMapConfigState, {
      ...defaultMapConfig,
      isMapServiceInitialized: false,
      activeBasemapId: 'areorthobackgroundzh',
      ready: true,
    });
    store.refreshState();
    service = TestBed.inject(EsriMapService);
    service.assignMapElement(document.createElement('div'));

    await vi.runAllTimersAsync();

    const baseLayers = service.getMapView().map?.basemap?.baseLayers;
    const wmtsLayer = baseLayers?.find((layer) => layer.id === 'areorthobackgroundzh-wmts-background');
    const wmsOverlay = baseLayers?.find((layer) => layer.id === 'areorthobackgroundzh');
    expect(wmtsLayer).toBeInstanceOf(WMTSLayer);
    expect(wmtsLayer?.visible).toBe(true);
    expect((wmtsLayer as WMTSLayer).activeLayer.id).toBe('ortho_aktuell');
    expect(wmsOverlay).toBeInstanceOf(WMSLayer);
    expect(wmsOverlay?.visible).toBe(true);
    expect((wmsOverlay as WMSLayer).sublayers.map((sublayer) => sublayer.name).toArray()).toEqual(['grenzen', 'gemeindegrenzen']);

    store.overrideSelector(selectActiveBasemapId, 'arelkbackgroundzh');
    store.refreshState();
    await vi.runAllTimersAsync();

    expect(wmtsLayer?.visible).toBe(false);
    expect(wmsOverlay?.visible).toBe(false);
    expect(baseLayers?.find((layer) => layer.id === 'arelkbackgroundzh')?.visible).toBe(true);
    const layerCount = baseLayers?.length;

    store.overrideSelector(selectActiveBasemapId, 'areorthobackgroundzh');
    store.refreshState();
    await vi.runAllTimersAsync();

    expect(baseLayers?.length).toBe(layerCount);
    expect(baseLayers?.find((layer) => layer.id === 'areorthobackgroundzh-wmts-background')).toBe(wmtsLayer);
    expect(baseLayers?.find((layer) => layer.id === 'areorthobackgroundzh')).toBe(wmsOverlay);
    expect(wmtsLayer?.visible).toBe(true);
    expect(wmsOverlay?.visible).toBe(true);
    vi.useRealTimers();
  });

  it('should add new items to the desired position', () => {
    const mapItem1 = createGb2WmsMapItemMock('mapOne');
    mapItem1.opacity = 0.5;
    mapItem1.visible = false;
    const mapItem2 = createGb2WmsMapItemMock('mapTwo', 2);
    mapItem2.settings.layers[0].visible = false;
    const attributeFilters: FilterConfiguration[] = [
      {
        name: 'Anzeigeoptionen nach Hauptnutzung',
        parameter: 'FILTER_GEBART',
        filterValues: [
          {
            isActive: true,
            values: ['Gebäude Wohnen'],
            name: 'Wohnen',
          },
          {
            isActive: false,
            values: ['Gebäude Wohnen'],
            name: 'Gewerbe und Verwaltung',
          },
          {
            isActive: false,
            values: ['Gebäude Wohnen'],
            name: 'Andere',
          },
        ],
      },
    ];
    const mapItem3 = createGb2WmsMapItemMock('mapThree', 1, true, 1, '123', false, undefined, attributeFilters);

    expect(mapMock.layers.length).toBe(getExpectedNumberOfLayersWithInternalLayers(0));
    service = TestBed.inject(EsriMapService);
    service.addGb2WmsLayer(mapItem1, 0);
    service.addGb2WmsLayer(mapItem2, 1);
    service.addGb2WmsLayer(mapItem3, 2);

    expect(mapMock.layers.length).toBe(getExpectedNumberOfLayersWithInternalLayers(3));
    // index <> position; position 0 should be the highest index for Esri.
    compareMapItemToEsriLayer(mapItem1, mapMock.layers.getItemAt(2)!);
    compareMapItemToEsriLayer(mapItem2, mapMock.layers.getItemAt(1)!);
    compareMapItemToEsriLayer(mapItem3, mapMock.layers.getItemAt(0)!);

    service.removeAllMapItems();
    service.addGb2WmsLayer(mapItem1, 0);
    service.addGb2WmsLayer(mapItem2, 0);
    service.addGb2WmsLayer(mapItem3, 0);

    expect(mapMock.layers.length).toBe(getExpectedNumberOfLayersWithInternalLayers(3));
    // index <> position; position 0 should be the highest index for Esri.
    expect(mapMock.layers.getItemAt(0)!.id).toBe(mapItem1.id);
    expect(mapMock.layers.getItemAt(1)!.id).toBe(mapItem2.id);
    expect(mapMock.layers.getItemAt(2)!.id).toBe(mapItem3.id);
    internalLayers.forEach((fixedLayer, idx) => {
      // assert that fixed layers are not changed
      // note: internal layers are at the end of all layers
      const internalLayerIndex = mapMock.layers.length - internalLayers.length + idx;
      expect(mapMock.layers.getItemAt(internalLayerIndex)!.id).toBe(fixedLayer.id);
    });
  });

  it('does not construct a duplicate WMS layer when the item already exists', () => {
    const item = createGb2WmsMapItemMock('duplicate', 2);
    service = TestBed.inject(EsriMapService);
    const createLayer = vi.spyOn(service as unknown as {createWmsLayer: () => WMSLayer}, 'createWmsLayer');
    service.addGb2WmsLayer(item, 0);
    const original = mapMock.layers.find((layer) => layer.id === item.id);
    service.addGb2WmsLayer(item, 0);

    expect(createLayer).toHaveBeenCalledTimes(1);
    expect(mapMock.layers.find((layer) => layer.id === item.id)).toBe(original);
    expect(mapMock.layers.filter((layer) => layer.id === item.id).length).toBe(1);
    createLayer.mockRestore();
  });

  it('does not refresh WMS for unchanged effective attribute parameters', () => {
    const item = createGb2WmsMapItemMock('filtered', 1);
    service = TestBed.inject(EsriMapService);
    service.addGb2WmsLayer(item, 0);
    const layer = mapMock.layers.find((entry) => entry.id === item.id) as WMSLayer;
    const refresh = vi.spyOn(layer, 'refresh').mockImplementation(() => undefined);
    layer.customLayerParameters = {existing: 'retained'};

    service.setAttributeFilters([{name: 'filter', value: 'a'}], item);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(layer.customLayerParameters).toEqual({existing: 'retained', filter: 'a'});
    const original = layer.customLayerParameters;

    service.setAttributeFilters([{name: 'filter', value: 'a'}], item);
    service.setAttributeFilters(
      [
        {name: 'filter', value: 'b'},
        {name: 'filter', value: 'a'},
      ],
      item,
    );
    service.setAttributeFilters([], item);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(layer.customLayerParameters).toBe(original);

    service.setAttributeFilters([{name: 'filter', value: 'b'}], item);
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(layer.customLayerParameters).toEqual({existing: 'retained', filter: 'b'});
  });

  it('does not refresh WMS when a changed date maps to the same formatted time parameters', () => {
    const initial = {start: new Date(2024, 0, 1), end: new Date(2025, 0, 1)};
    const item = createGb2WmsMapItemMock('time', 1, true, 1, 'time', false, initial, undefined, {
      name: 'Year',
      dateFormat: 'YYYY',
      minimumDate: '2020',
      maximumDate: '2030',
      alwaysMaxRange: false,
      sourceType: 'parameter',
      source: {startRangeParameter: 'from', endRangeParameter: 'to', layerIdentifiers: []},
    });
    service = TestBed.inject(EsriMapService);
    service.addGb2WmsLayer(item, 0);
    const layer = mapMock.layers.find((entry) => entry.id === item.id) as WMSLayer;
    const refresh = vi.spyOn(layer, 'refresh').mockImplementation(() => undefined);
    expect(layer.customLayerParameters).toEqual({from: '2024', to: '2025'});

    service.setTimeSliderExtent({start: new Date(2024, 5, 1), end: new Date(2025, 5, 1)}, item);
    expect(refresh).not.toHaveBeenCalled();
    service.setTimeSliderExtent({start: new Date(2023, 0, 1), end: new Date(2025, 0, 1)}, item);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(layer.customLayerParameters).toEqual({from: '2023', to: '2025'});
  });

  it('configures initial time and attribute parameters before attachment without refreshing', () => {
    const initial = {start: new Date(2024, 0, 1), end: new Date(2025, 0, 1)};
    const item = createGb2WmsMapItemMock(
      'initial-filters',
      1,
      true,
      1,
      'initial-filters',
      false,
      initial,
      [{name: 'Category', parameter: 'category', filterValues: [{name: 'A', values: ['A'], isActive: false}]}],
      {
        name: 'Year',
        dateFormat: 'YYYY',
        minimumDate: '2020',
        maximumDate: '2030',
        alwaysMaxRange: false,
        sourceType: 'parameter',
        source: {startRangeParameter: 'from', endRangeParameter: 'to', layerIdentifiers: []},
      },
    );
    service = TestBed.inject(EsriMapService);
    const refresh = vi.spyOn(WMSLayer.prototype, 'refresh').mockImplementation(() => undefined);
    try {
      service.addGb2WmsLayer(item, 0);
      const layer = mapMock.layers.find((entry) => entry.id === item.id) as WMSLayer;
      expect(layer.customLayerParameters).toEqual({from: '2024', to: '2025', category: "'A'"});
      expect(refresh).not.toHaveBeenCalled();

      service.setAttributeFilters([{name: 'category', value: "'B'"}], item);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(layer.customLayerParameters).toEqual({from: '2024', to: '2025', category: "'B'"});
    } finally {
      refresh.mockRestore();
    }
  });

  it('retains equivalent time sublayers and refreshes only for changed selections', () => {
    const extent = {start: new Date('2020-01-01T00:00:00Z'), end: new Date('2022-01-01T00:00:00Z')};
    const item = createGb2WmsMapItemMock('time-layers', 4, true, 1, 'time-layers', false, extent, undefined, {
      name: 'Year',
      dateFormat: 'YYYY',
      minimumDate: '2020',
      maximumDate: '2024',
      alwaysMaxRange: false,
      sourceType: 'layer',
      source: {
        layers: [
          {layerName: 'layer0_time-layers', date: '2020'},
          {layerName: 'layer1_time-layers', date: '2021'},
          {layerName: 'layer2_time-layers', date: '2022'},
        ],
      },
    });
    service = TestBed.inject(EsriMapService);
    service.addGb2WmsLayer(item, 0);
    const layer = mapMock.layers.find((entry) => entry.id === item.id) as WMSLayer;
    const refresh = vi.spyOn(layer, 'refresh').mockImplementation(() => undefined);
    const previous = layer.sublayers;
    const original = previous.toArray();
    expect(original.map((entry) => entry.name)).toEqual(['layer3_time-layers', 'layer1_time-layers', 'layer0_time-layers']);

    service.setTimeSliderExtent({start: extent.start, end: new Date('2022-01-01T00:00:00Z')}, item);
    expect(refresh).not.toHaveBeenCalled();
    expect(layer.sublayers).toBe(previous);

    service.setTimeSliderExtent({start: new Date('2021-01-01T00:00:00Z'), end: new Date('2023-01-01T00:00:00Z')}, item);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(layer.sublayers.map((entry) => entry.name).toArray()).toEqual([
      'layer3_time-layers',
      'layer2_time-layers',
      'layer1_time-layers',
    ]);
    expect(layer.sublayers.getItemAt(0)).toBe(original[0]);
    expect(layer.sublayers.getItemAt(2)).toBe(original[1]);
  });

  it('should remove an existing item', () => {
    const mapItem1 = createGb2WmsMapItemMock('mapOne');
    const mapItem2 = createGb2WmsMapItemMock('mapTwo');
    const mapItem3 = createGb2WmsMapItemMock('mapThree');
    service = TestBed.inject(EsriMapService);
    service.addGb2WmsLayer(mapItem1, 0);
    service.addGb2WmsLayer(mapItem2, 1);
    service.addGb2WmsLayer(mapItem3, 2);

    expect(mapMock.layers.length).toBe(getExpectedNumberOfLayersWithInternalLayers(3));

    service.removeMapItem(mapItem2.id);

    expect(mapMock.layers.length).toBe(getExpectedNumberOfLayersWithInternalLayers(2));
    expect(mapMock.layers.some((l) => l.id === mapItem1.id)).toBe(true);
    expect(mapMock.layers.some((l) => l.id === mapItem2.id)).toBe(false);
    expect(mapMock.layers.some((l) => l.id === mapItem3.id)).toBe(true);
    internalLayers.forEach((fixedLayer) => {
      expect(mapMock.layers.some((l) => l.id === fixedLayer.id)).toBe(true);
    });
  });

  it('should remove all existing items without internal layers - those must be cleared instead', () => {
    const mapItem1 = createGb2WmsMapItemMock('mapOne');
    const mapItem2 = createGb2WmsMapItemMock('mapTwo');
    const mapItem3 = createGb2WmsMapItemMock('mapThree');
    service = TestBed.inject(EsriMapService);
    service.addGb2WmsLayer(mapItem1, 0);
    service.addGb2WmsLayer(mapItem2, 1);
    service.addGb2WmsLayer(mapItem3, 2);

    const userDrawingLayerIds = Object.values(UserDrawingLayer).map((drawingLayer) => createDrawingMapItemMock(drawingLayer).id);
    mapMock.layers.addMany(userDrawingLayerIds.map((id) => new GraphicsLayer({id})));
    const internalLayerSpies = internalLayers.map((internalLayer) => vi.spyOn(internalLayer, 'removeAll'));

    expect(mapMock.layers.length).toBe(getExpectedNumberOfLayersWithInternalLayers(3 + userDrawingLayerIds.length));

    service.removeAllMapItems();

    expect(mapMock.layers.length).toBe(getExpectedNumberOfLayersWithInternalLayers(0));
    internalLayers.forEach((internalLayer) => {
      expect(mapMock.layers.some((l) => l.id === internalLayer.id)).toBe(true);
    });
    internalLayerSpies.forEach((internalLayerSpy) => {
      expect(internalLayerSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('should reorder existing items to the desired position', () => {
    const mapItem1 = createGb2WmsMapItemMock('mapOne');
    const mapItem2 = createGb2WmsMapItemMock('mapTwo');
    const mapItem3 = createGb2WmsMapItemMock('mapThree');
    service = TestBed.inject(EsriMapService);
    service.addGb2WmsLayer(mapItem1, 0);
    service.addGb2WmsLayer(mapItem2, 1);
    service.addGb2WmsLayer(mapItem3, 2);
    // order: mapItem1, mapItem2, mapItem3

    service.reorderMapItem(0, 0);
    // order: mapItem2, mapItem1, mapItem3 (no change)

    // index <> position; position 0 should be the highest index for Esri.
    expect(mapMock.layers.getItemAt(0)!.id).toBe(mapItem3.id);
    expect(mapMock.layers.getItemAt(1)!.id).toBe(mapItem2.id);
    expect(mapMock.layers.getItemAt(2)!.id).toBe(mapItem1.id);

    service.reorderMapItem(0, 1);
    // order: mapItem2, mapItem1, mapItem3

    // index <> position; position 0 should be the highest index for Esri.
    expect(mapMock.layers.getItemAt(0)!.id).toBe(mapItem3.id);
    expect(mapMock.layers.getItemAt(1)!.id).toBe(mapItem1.id);
    expect(mapMock.layers.getItemAt(2)!.id).toBe(mapItem2.id);
    internalLayers.forEach((fixedLayer, idx) => {
      // assert that fixed layers are not changed
      // note: internal layers are at the end of all layers
      const internalLayerIndex = mapMock.layers.length - internalLayers.length + idx;
      expect(mapMock.layers.getItemAt(internalLayerIndex)!.id).toBe(fixedLayer.id);
    });
  });

  it('should reorder sublayers from existing items to the desired position', () => {
    const mapItem = createGb2WmsMapItemMock('topic', 3);
    service = TestBed.inject(EsriMapService);
    service.addGb2WmsLayer(mapItem, 0);
    const wmsLayer = mapMock.layers.getItemAt(0) as WMSLayer;
    // order: layer2, layer1, layer0

    // index <> position; position 0 should be the highest index for Esri.
    expect(wmsLayer.sublayers.getItemAt(0)!.id).toBe(2);
    expect(wmsLayer.sublayers.getItemAt(1)!.id).toBe(1);
    expect(wmsLayer.sublayers.getItemAt(2)!.id).toBe(0);

    service.reorderSublayer(mapItem, 0, 0);
    // order: layer2, layer1, layer0

    // index <> position; position 0 should be the highest index for Esri.
    expect(wmsLayer.sublayers.getItemAt(0)!.id).toBe(2);
    expect(wmsLayer.sublayers.getItemAt(1)!.id).toBe(1);
    expect(wmsLayer.sublayers.getItemAt(2)!.id).toBe(0);

    service.reorderSublayer(mapItem, 0, 1);
    // order: layer2, layer0, layer1

    // index <> position; position 0 should be the highest index for Esri.
    expect(wmsLayer.sublayers.getItemAt(0)!.id).toBe(2);
    expect(wmsLayer.sublayers.getItemAt(1)!.id).toBe(0);
    expect(wmsLayer.sublayers.getItemAt(2)!.id).toBe(1);
  });

  it('renders statistics features with their output SRS and dedicated style without replacing the selection area', () => {
    service = TestBed.inject(EsriMapService);
    service.clearInternalDrawingLayer(InternalDrawingLayer.StatisticsHighlight);
    service.clearInternalDrawingLayer(InternalDrawingLayer.StatisticsArea);
    const geometry: Point & HasSrs = {type: 'Point', coordinates: [2680600, 1254500], srs: 2056};
    service.addGeometryToInternalDrawingLayer(geometry, InternalDrawingLayer.StatisticsArea);
    service.addGeometryToInternalDrawingLayer(geometry, InternalDrawingLayer.StatisticsHighlight);
    const highlight = internalLayers.find((layer) => layer.id === `${internalLayerPrefix}${InternalDrawingLayer.StatisticsHighlight}`)!;
    const area = internalLayers.find((layer) => layer.id === `${internalLayerPrefix}${InternalDrawingLayer.StatisticsArea}`)!;
    expect(highlight.graphics).toHaveLength(1);
    expect(highlight.graphics.getItemAt(0)?.geometry).toMatchObject({
      type: 'point',
      x: 2680600,
      y: 1254500,
      spatialReference: {wkid: 2056},
    });
    expect(highlight.graphics.getItemAt(0)?.symbol).toMatchObject({
      type: 'simple-marker',
      size: 8,
      color: {r: 255, g: 255, b: 0, a: 0.8},
    });
    service.clearInternalDrawingLayer(InternalDrawingLayer.StatisticsHighlight);
    expect(highlight.graphics).toHaveLength(0);
    expect(area.graphics).toHaveLength(1);
    service.clearInternalDrawingLayer(InternalDrawingLayer.StatisticsArea);
  });

  describe('clearInternalDrawingLayer', () => {
    it('clear all geometries from an internal layers', () => {
      for (const internalDrawingLayerKey in InternalDrawingLayer) {
        const internalDrawingLayer: InternalDrawingLayer =
          InternalDrawingLayer[internalDrawingLayerKey as keyof typeof InternalDrawingLayer];
        const internalLayer = internalLayers.find((layer) => layer.id === `${internalLayerPrefix}${internalDrawingLayer}`);

        expect(internalLayer).toBeDefined();

        const internalLayerSpy = vi.spyOn(internalLayer as GraphicsLayer, 'removeAll');
        service = TestBed.inject(EsriMapService);
        service.clearInternalDrawingLayer(internalDrawingLayer);

        expect(internalLayerSpy).toHaveBeenCalledTimes(1);
      }
    });
  });

  describe('removeGeometryFromInternalDrawingLayer', () => {
    it('should remove a given geometry from an internal drawing layer', () => {
      const internalDrawingLayer: InternalDrawingLayer = InternalDrawingLayer.SearchResultHighlight;
      const internalLayer = internalLayers.find((layer) => layer.id === `${internalLayerPrefix}${internalDrawingLayer}`);

      expect(internalLayer).toBeDefined();

      const graphic = new Graphic({
        attributes: {
          // eslint-disable-next-line @typescript-eslint/naming-convention
          __id: 'asdf',
        },
      });

      internalLayer!.add(graphic);

      const internalLayerSpy = vi.spyOn(internalLayer as GraphicsLayer, 'removeMany');

      service = TestBed.inject(EsriMapService);
      service.removeGeometryFromInternalDrawingLayer(InternalDrawingLayer.SearchResultHighlight, 'asdf');
      expect(internalLayerSpy).toHaveBeenCalledWith([graphic]);
    });
  });

  describe('moveLayerToTop', () => {
    it('should not do anything if esri layer is not found', () => {
      const reorderSpy = vi.spyOn(mapMock, 'reorder');
      const findEsriLayerSpy = vi.spyOn(mapViewService, 'findEsriLayer').mockReturnValue(undefined);
      service = TestBed.inject(EsriMapService);
      service.moveLayerToTop({id: 'asdf'} as ActiveMapItem);

      expect(findEsriLayerSpy).toHaveBeenCalledWith('asdf');
      expect(reorderSpy).not.toHaveBeenCalled();
    });

    it('should attempt to reorder if a layer was found', () => {
      const mockLayer = {id: 'asdf'} as Layer;
      const reorderSpy = vi.spyOn(mapMock.layers, 'reorder');
      const findEsriLayerSpy = vi.spyOn(mapViewService, 'findEsriLayer').mockReturnValue(mockLayer);
      service = TestBed.inject(EsriMapService);
      service.moveLayerToTop({id: 'asdf'} as ActiveMapItem);
      expect(findEsriLayerSpy).toHaveBeenCalledWith('asdf');
      expect(reorderSpy).toHaveBeenCalledWith(mockLayer, -1);
    });
  });

  describe('handleZoom', () => {
    it('should not zoom in if current zoom level already is too small', () => {
      mapViewMock.zoom = 3000;
      service = TestBed.inject(EsriMapService);
      service.handleZoom('zoomIn');
      expect(mapViewMock.zoom).toBe(3000);
    });

    it('should zoom in if the zoom level is still small enough', () => {
      expect(mapViewMock.zoom).toBe(0);
      service = TestBed.inject(EsriMapService);
      service.handleZoom('zoomIn');
      expect(mapViewMock.zoom).toBe(1);
    });

    it('should zoom out if the zoom level large enough', () => {
      expect(mapViewMock.zoom).toBe(0);
      service = TestBed.inject(EsriMapService);
      service.handleZoom('zoomOut');
      expect(mapViewMock.zoom).toBe(-1);
    });

    it('should not zoom out if the zoom level is too small', () => {
      mapViewMock.zoom = -2;
      mapViewMock.scale = 3000;
      service = TestBed.inject(EsriMapService);
      service.handleZoom('zoomOut');
      expect(mapViewMock.zoom).toBe(-2);
    });

    it('should not zoom out if the scale level is too large', () => {
      mapViewMock.zoom = -2;
      mapViewMock.scale = 3000;
      service = TestBed.inject(EsriMapService);
      service.handleZoom('zoomOut');
      expect(mapViewMock.zoom).toBe(-2);
    });
  });

  describe('zoomToExtent', () => {
    const goTo = vi.fn();

    beforeEach(() => {
      mapViewMock.goTo = goTo;
      goTo.mockResolvedValue(undefined);
      service = TestBed.inject(EsriMapService);
    });

    it('uses the existing point scale and animation duration', async () => {
      await service.zoomToExtent({type: 'Point', coordinates: [10, 20], srs: 2056}, undefined, 200);

      expect(goTo).toHaveBeenCalledExactlyOnceWith(
        {center: expect.objectContaining({x: 10, y: 20, spatialReference: expect.objectContaining({wkid: 2056})}), scale: 750},
        {duration: 200},
      );
    });

    it('fits all multipoint coordinates with the existing extent margin', async () => {
      await service.zoomToExtent({
        type: 'MultiPoint',
        coordinates: [
          [0, 0],
          [10, 20],
          [5, 10],
        ],
        srs: 2056,
      });

      expect(goTo).toHaveBeenCalledOnce();
      const extent = goTo.mock.calls[0][0] as Extent;
      expect(extent.xmin).toBeCloseTo(-0.375);
      expect(extent.xmax).toBeCloseTo(10.375);
      expect(extent.ymin).toBeCloseTo(-0.75);
      expect(extent.ymax).toBeCloseTo(20.75);
      expect(extent.spatialReference.wkid).toBe(2056);
    });

    it('fits combined bounds of nested collections with the requested margin and duration', async () => {
      await service.zoomToExtent(
        {
          type: 'GeometryCollection',
          srs: 2056,
          geometries: [
            {type: 'Point', coordinates: [0, 0]},
            {
              type: 'GeometryCollection',
              geometries: [
                {
                  type: 'LineString',
                  coordinates: [
                    [5, 10],
                    [10, 20],
                  ],
                },
              ],
            },
            {type: 'MultiPoint', coordinates: []},
          ],
        },
        1.2,
        200,
      );

      expect(goTo).toHaveBeenCalledOnce();
      const extent = goTo.mock.calls[0][0] as Extent;
      expect(extent.xmin).toBeCloseTo(-1);
      expect(extent.xmax).toBeCloseTo(11);
      expect(extent.ymin).toBeCloseTo(-2);
      expect(extent.ymax).toBeCloseTo(22);
      expect(extent.spatialReference.wkid).toBe(2056);
      expect(goTo.mock.calls[0][1]).toEqual({duration: 200});
    });

    it('uses point zoom when a collection has only one distinct position', async () => {
      await service.zoomToExtent({
        type: 'GeometryCollection',
        srs: 2056,
        geometries: [
          {type: 'Point', coordinates: [10, 20]},
          {type: 'MultiPoint', coordinates: [[10, 20]]},
        ],
      });

      expect(goTo).toHaveBeenCalledExactlyOnceWith({center: expect.objectContaining({x: 10, y: 20}), scale: 750}, {duration: undefined});
    });

    it.each<GeometryWithSrs>([
      {type: 'Point', coordinates: [], srs: 2056},
      {type: 'MultiPoint', coordinates: [], srs: 2056},
      {type: 'Polygon', coordinates: [], srs: 2056},
      {type: 'GeometryCollection', geometries: [{type: 'GeometryCollection', geometries: []}], srs: 2056},
    ])('does not navigate for empty $type', async (geometry) => {
      await service.zoomToExtent(geometry);
      expect(goTo).not.toHaveBeenCalled();
    });
  });

  describe('setScale', () => {
    it('should set the scale correcly', () => {
      expect(mapViewMock.scale).toBe(0);
      service = TestBed.inject(EsriMapService);
      service.setScale(3000);
      expect(mapViewMock.scale).toBe(3000);
    });
  });

  describe('setViewPadding', () => {
    it('updates the padding of an initialized map view', () => {
      const padding = {top: 88, right: 474, bottom: 88, left: 474};
      service = TestBed.inject(EsriMapService);

      service.setViewPadding(padding);
      TestBed.tick();

      expect(mapViewMock.padding).toEqual(padding);

      service.setViewPadding(undefined);
      TestBed.tick();

      expect(mapViewMock.padding).toEqual({top: 0, right: 0, bottom: 0, left: 0});
    });

    it('applies padding that is set before the map view is initialized', async () => {
      vi.useFakeTimers();
      const padding = {top: 88, right: 474, bottom: 88, left: 612};
      store.overrideSelector(selectMapConfigState, {
        ...defaultMapConfig,
        isMapServiceInitialized: false,
        center: {x: 1408, y: 1337},
        scale: 12,
        rotation: 0,
        srsId: 2056,
        ready: true,
      });
      store.refreshState();
      mapViewService.mapView.set(undefined);
      service = TestBed.inject(EsriMapService);

      service.setViewPadding(padding);
      service.assignMapElement(document.createElement('div'));
      await vi.runAllTimersAsync();

      expect(service.getMapView().padding).toEqual(padding);
      service.deInit();
      vi.useRealTimers();
    });
  });

  describe('resetExtent', () => {
    it('should reset the extent correctly', () => {
      vi.spyOn(initialMapExtentService, 'calculateInitialExtent').mockReturnValue({x: 12, y: 13, scale: 14});
      service = TestBed.inject(EsriMapService);
      service.resetExtent();
      expect(mapViewMock.center.x).toBe(12);
      expect(mapViewMock.center.y).toBe(13);
      expect(mapViewMock.scale).toBe(14);
    });

    it('uses the effective MapView padding when resetting a padded view', () => {
      const padding = {top: 88, right: 474, bottom: 88, left: 474};
      vi.spyOn(initialMapExtentService, 'calculateInitialExtentForPaddedView').mockReturnValue({x: 22, y: 23, scale: 24});
      service = TestBed.inject(EsriMapService);
      service.setViewPadding(padding);

      service.resetExtent();

      expect(initialMapExtentService.calculateInitialExtentForPaddedView).toHaveBeenCalledWith(padding);
      expect(mapViewMock.center.x).toBe(22);
      expect(mapViewMock.center.y).toBe(23);
      expect(mapViewMock.scale).toBe(24);
    });

    it('uses the padded-view calculation when desktop UI is explicitly hidden', () => {
      const padding = {top: 0, right: 0, bottom: 0, left: 0};
      vi.spyOn(initialMapExtentService, 'calculateInitialExtentForPaddedView').mockReturnValue({x: 32, y: 33, scale: 34});
      service = TestBed.inject(EsriMapService);
      service.setViewPadding(padding);

      service.resetExtent();

      expect(initialMapExtentService.calculateInitialExtentForPaddedView).toHaveBeenCalledWith(padding);
      expect(mapViewMock.center.x).toBe(32);
      expect(mapViewMock.center.y).toBe(33);
      expect(mapViewMock.scale).toBe(34);
    });
  });

  describe('cancelEditMode', () => {
    let reactiveUtilsOnCallback: ReactiveOnCallback<ClickEvent>;

    async function enterEditMode() {
      await reactiveUtilsOnCallback({
        button: EsriMouseButtonType.RightClick,
        type: 'click',
      } as ClickEvent);
    }

    beforeEach(async () => {
      vi.useFakeTimers();

      vi.spyOn(reactiveUtils, 'on').mockImplementation((_: () => void, eventType: string, cb: ReactiveOnCallback<ClickEvent>) => {
        if (eventType === 'click') {
          reactiveUtilsOnCallback = cb;
        }
        return {remove: vi.fn()} as ResourceHandle;
      });

      store.overrideSelector(selectActiveTool, undefined);
      store.refreshState();

      vi.spyOn(toolServiceSpy, 'editDrawing').mockImplementation(vi.fn());
      vi.spyOn(HitTestSelectionUtils, 'selectFeatureFromHitTestResult').mockReturnValue(new Graphic());
      vi.spyOn(mapViewMock, 'hitTest').mockResolvedValue({results: []});

      service = TestBed.inject(EsriMapService);

      // Forcefully re-attach the click listener to a newly created map.
      // We're collecting that with the spy further up.
      service.mapContainerElement.set(document.createElement('div'));
      await vi.runAllTimersAsync();

      // Setting the map container makes the service create a new MapView itself, so we need to overwrite that again with the mock.
      mapViewService.mapView.set(mapViewMock);
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it('should cancel the edit mode and tool if it was active', async () => {
      await enterEditMode();

      expect(toolServiceSpy.editDrawing).toHaveBeenCalledOnce();

      service.cancelEditMode();

      expect(toolServiceSpy.editDrawing).toHaveBeenCalledOnce();

      expect(toolServiceSpy.cancelTool).toHaveBeenCalledOnce();
    });

    it('should not cancel edit mode and tool if edit mode was not active', () => {
      service.cancelEditMode();

      expect(toolServiceSpy.cancelTool).not.toHaveBeenCalled();
    });

    it('should not attempt to double-cancel the tool', async () => {
      await enterEditMode();

      service.cancelEditMode();
      service.cancelEditMode();

      expect(toolServiceSpy.cancelTool).toHaveBeenCalledOnce();
    });
  });

  describe('feature info layer visibility', () => {
    let mapItem: Gb2WmsActiveMapItem;
    let wmsLayer: WMSLayer;
    let sublayer: WMSSublayer;
    const source = {sourceType: 'feature_info' as const, mapItemId: 'topic', layerName: 'layer0_topic'};

    beforeEach(() => {
      mapItem = createGb2WmsMapItemMock(source.mapItemId, 1);
      mapItem.settings.layers[0].minScale = 10000;
      mapItem.settings.layers[0].maxScale = 50000;
      store.overrideSelector(selectAllItems, [mapItem]);
      store.refreshState();
      sublayer = new WMSSublayer({name: source.layerName, visible: true});
      wmsLayer = new WMSLayer({id: source.mapItemId, sublayers: [sublayer]});
      vi.spyOn(wmsLayer, 'loadStatus', 'get').mockReturnValue('loaded');
      mapMock.add(wmsLayer);
      mapViewMock.scale = 20000;
      service = TestBed.inject(EsriMapService);
    });

    it('uses API ranges when explicitly configured sublayers have no Esri limits', () => {
      expect(service.getFeatureInfoScaleRange(source)).toEqual({minScale: 10000, maxScale: 50000});
    });

    it('does not apply a catalog topic minimum that does not restrict rendering', () => {
      const item = new Gb2WmsActiveMapItem({id: source.mapItemId, minScale: 100000, layers: mapItem.settings.layers} as TopicMap);
      store.overrideSelector(selectAllItems, [item]);
      store.refreshState();
      expect(service.getFeatureInfoScaleRange(source)).toEqual({minScale: 10000, maxScale: 50000});
    });

    it('intersects effective topic, sublayer and parent limits', () => {
      const parent = new WMSSublayer({name: 'parent', maxScale: 15000, minScale: 40000, sublayers: [sublayer]});
      wmsLayer.sublayers = [parent];
      wmsLayer.maxScale = 12000;
      wmsLayer.minScale = 45000;
      sublayer.maxScale = 14000;
      sublayer.minScale = 35000;
      expect(service.getFeatureInfoScaleRange(source)).toEqual({minScale: 15000, maxScale: 35000});
    });

    it('does not use an unrelated topic or a layer with the same name', () => {
      expect(service.getFeatureInfoScaleRange({...source, mapItemId: 'other-topic'})).toBeUndefined();
      expect(service.getFeatureInfoScaleRange({...source, layerName: 'other-layer'})).toBeUndefined();
    });

    it('resolves single-layer items by the displayed item ID', () => {
      const singleItem = new Gb2WmsActiveMapItem({id: 'topic', layers: mapItem.settings.layers} as TopicMap, mapItem.settings.layers[0]);
      const singleWmsLayer = new WMSLayer({id: singleItem.id, sublayers: [{name: source.layerName, visible: true}]});
      vi.spyOn(singleWmsLayer, 'loadStatus', 'get').mockReturnValue('loaded');
      mapMock.add(singleWmsLayer);
      store.overrideSelector(selectAllItems, [singleItem]);
      store.refreshState();
      expect(service.getFeatureInfoScaleRange({sourceType: 'feature_info', mapItemId: singleItem.id, layerName: source.layerName})).toEqual(
        {
          minScale: 10000,
          maxScale: 50000,
        },
      );
    });

    it('returns no range for missing, loading or contradictory sources', () => {
      vi.spyOn(wmsLayer, 'loadStatus', 'get').mockReturnValue('loading');
      expect(service.getFeatureInfoScaleRange(source)).toBeUndefined();
      vi.spyOn(wmsLayer, 'loadStatus', 'get').mockReturnValue('loaded');
      wmsLayer.maxScale = 100000;
      expect(service.getFeatureInfoScaleRange(source)).toBeUndefined();
      mapMock.remove(wmsLayer);
      expect(service.getFeatureInfoScaleRange(source)).toBeUndefined();
    });

    it('observes live scale, switches, opacity and removal, and releases its watcher', () => {
      let evaluate = vi.fn();
      const remove = vi.fn();
      vi.mocked(reactiveUtils.watch).mockImplementation(((getValue: () => boolean, callback: (value: boolean) => void) => {
        evaluate = vi.fn(() => callback(getValue()));
        evaluate();
        return {remove};
      }) as typeof reactiveUtils.watch);
      const visible = vi.fn();
      const subscription = service.observeFeatureInfoLayerVisibility(source).subscribe(visible);
      expect(visible).toHaveBeenLastCalledWith(true);
      // No store extent update: visibility must already follow the navigation scale.
      mapViewMock.scale = 9999;
      evaluate();
      expect(visible).toHaveBeenLastCalledWith(false);
      mapViewMock.scale = 10000;
      evaluate();
      expect(visible).toHaveBeenLastCalledWith(true);
      mapViewMock.scale = 50001;
      evaluate();
      expect(visible).toHaveBeenLastCalledWith(true);
      mapViewMock.scale = 20000;
      evaluate();
      expect(visible).toHaveBeenLastCalledWith(true);
      sublayer.visible = false;
      evaluate();
      expect(visible).toHaveBeenLastCalledWith(false);
      sublayer.visible = true;
      wmsLayer.opacity = 0;
      evaluate();
      expect(visible).toHaveBeenLastCalledWith(false);
      wmsLayer.opacity = 1;
      evaluate();
      expect(visible).toHaveBeenLastCalledWith(true);
      mapMock.remove(wmsLayer);
      evaluate();
      expect(visible).toHaveBeenLastCalledWith(false);
      subscription.unsubscribe();
      expect(remove).toHaveBeenCalledOnce();
    });

    it('reacts through the real Esri watcher to live properties and map collection removal', async () => {
      const original = await vi.importActual<typeof reactiveUtils>('@arcgis/core/core/reactiveUtils');
      vi.mocked(reactiveUtils.watch).mockImplementation(original.watch);
      const liveScale = new WMSSublayer({maxScale: 20000});
      Object.defineProperty(mapViewMock, 'scale', {
        get: () => liveScale.maxScale,
        set: (scale: number) => (liveScale.maxScale = scale),
        configurable: true,
      });
      const visible = vi.fn();
      const subscription = service.observeFeatureInfoLayerVisibility(source).subscribe(visible);
      expect(visible).toHaveBeenLastCalledWith(true);
      mapViewMock.scale = 5000;
      expect(visible).toHaveBeenLastCalledWith(false);
      mapViewMock.scale = 12000;
      expect(visible).toHaveBeenLastCalledWith(true);
      wmsLayer.visible = false;
      expect(visible).toHaveBeenLastCalledWith(false);
      wmsLayer.visible = true;
      expect(visible).toHaveBeenLastCalledWith(true);
      mapMock.remove(wmsLayer);
      expect(visible).toHaveBeenLastCalledWith(false);
      subscription.unsubscribe();
    });
  });

  describe('feature info extent zoom', () => {
    const scaleRange = {minScale: 10000, maxScale: 50000};
    const polygon: GeometryWithSrs = {
      type: 'Polygon',
      srs: 2056,
      coordinates: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
          [0, 0],
        ],
      ],
    };
    const goTo = vi.fn().mockResolvedValue(undefined);

    beforeEach(() => {
      Object.assign(mapViewMock, {
        goTo,
        spatialReference: new SpatialReference({wkid: 2056}),
        width: 1000,
        height: 800,
        rotation: 0,
        resolution: 1,
        scale: 10000,
        padding: {top: 0, right: 0, bottom: 0, left: 0},
      });
      service = TestBed.inject(EsriMapService);
    });

    it('clamps a point zoom before navigation while preserving the old default without limits', () => {
      const point: GeometryWithSrs = {type: 'Point', srs: 2056, coordinates: [1, 2]};
      service.zoomToExtent(point, undefined, 400, scaleRange);
      expect(goTo).toHaveBeenCalledOnce();
      expect(goTo).toHaveBeenLastCalledWith({center: expect.any(EsriPoint), scale: 10001}, {duration: 400});
      service.zoomToExtent(point);
      expect(goTo).toHaveBeenLastCalledWith({center: expect.any(EsriPoint), scale: 750}, {duration: undefined});
    });

    it('clamps a small polygon without first navigating to an invisible scale', () => {
      service.zoomToExtent(polygon, 1, undefined, scaleRange);
      expect(goTo).toHaveBeenCalledOnce();
      expect(goTo).toHaveBeenLastCalledWith({center: expect.any(EsriPoint), scale: 10001}, {duration: undefined});
    });

    it('preserves the native extent target when it is already in the visible range', () => {
      const largePolygon = {
        ...polygon,
        coordinates: [
          [
            [0, 0],
            [2000, 0],
            [2000, 1000],
            [0, 1000],
            [0, 0],
          ],
        ],
      } as GeometryWithSrs;
      service.zoomToExtent(largePolygon, 1, undefined, scaleRange);
      expect(goTo.mock.lastCall?.[0]).toMatchObject({xmin: 0, ymin: 0, xmax: 2000, ymax: 1000});
    });

    it('accounts for viewport padding and rotation before limiting the zoom-out boundary', () => {
      const largePolygon = {
        ...polygon,
        coordinates: [
          [
            [0, 0],
            [2000, 0],
            [2000, 1000],
            [0, 1000],
            [0, 0],
          ],
        ],
      } as GeometryWithSrs;
      mapViewMock.padding = {top: 300, bottom: 300, left: 0, right: 0};
      mapViewMock.rotation = 90;
      service.zoomToExtent(largePolygon, 1, undefined, scaleRange);
      expect(goTo).toHaveBeenLastCalledWith({center: expect.any(EsriPoint), scale: 50000}, {duration: undefined});
    });

    it('does not navigate when the permitted range is empty', () => {
      service.zoomToExtent(polygon, undefined, undefined, {minScale: 50000, maxScale: 10000});
      expect(goTo).not.toHaveBeenCalled();
    });
  });

  describe('ÖREB extract feature highlighting', () => {
    const source = {
      sourceType: 'oereb_extract' as const,
      mapItemId: null,
      layerName: null,
    };

    beforeEach(() => {
      service = TestBed.inject(EsriMapService);
    });

    it('does not define a feature info scale range', () => {
      expect(service.getFeatureInfoScaleRange(source)).toBeUndefined();
    });

    it('always reports the ÖREB extract as visible', () => {
      // No active map items or corresponding WMS layer are required.
      store.overrideSelector(selectAllItems, []);
      store.refreshState();

      const visible = vi.fn();
      const subscription = service.observeFeatureInfoLayerVisibility(source).subscribe(visible);

      expect(visible).toHaveBeenCalledWith(true);

      subscription.unsubscribe();
    });

    it('remains visible regardless of map scale or map layer visibility', () => {
      const visible = vi.fn();
      const subscription = service.observeFeatureInfoLayerVisibility(source).subscribe(visible);

      expect(visible).toHaveBeenLastCalledWith(true);

      mapViewMock.scale = 1;
      mapViewMock.scale = 1000000;

      expect(visible).toHaveBeenLastCalledWith(true);
      expect(visible).toHaveBeenCalledTimes(1);

      subscription.unsubscribe();
    });

    it('does not require an initialized map view to report visibility', () => {
      mapViewService.mapView.set(undefined);

      const visible = vi.fn();
      const subscription = service.observeFeatureInfoLayerVisibility(source).subscribe(visible);

      expect(visible).toHaveBeenCalledWith(true);

      subscription.unsubscribe();
    });
  });
});
