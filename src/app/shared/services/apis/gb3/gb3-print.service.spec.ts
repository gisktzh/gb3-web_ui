/* eslint-disable @typescript-eslint/naming-convention */

import {TestBed} from '@angular/core/testing';
import {provideHttpClientTesting} from '@angular/common/http/testing';
import {PrintCreateData, PrintNew} from '../../../models/gb3-api-generated.interfaces';
import {HttpClient, provideHttpClient, withInterceptorsFromDi} from '@angular/common/http';
import {of} from 'rxjs';
import {Gb3PrintService} from './gb3-print.service';
import {PrintCreation} from '../../../interfaces/print.interface';
import {ConfigService} from '../../config.service';
import {PrintableOverlayItem} from '../../../interfaces/overlay-print.interface';
import {FeatureInfoQueryLocation} from '../../../interfaces/feature-info.interface';
import {provideMockStore} from '@ngrx/store/testing';
import {Gb3StyledInternalDrawingRepresentation} from '../../../interfaces/internal-drawing-representation.interface';
import {
  createDrawingMapItemMock,
  createExternalWmsMapItemMock,
  createGb2WmsMapItemMock,
} from '../../../../testing/map-testing/active-map-item-test.utils';
import {UserDrawingLayer} from '../../../enums/drawing-layer.enum';
import {UuidUtils} from '../../../utils/uuid.utils';
import {BasemapConfigService} from '../../../../map/services/basemap-config.service';
import {Basemap} from '../../../interfaces/basemap.interface';
import {PrintData} from '../../../../map/interfaces/print-data.interface';
import {TimeService} from '../../../interfaces/time-service.interface';
import {TimeSliderConfiguration} from '../../../interfaces/topic.interface';
import {DRAWING_SYMBOLS_SERVICE, TIME_SERVICE} from '../../../../app.tokens';
import {DrawingSymbolServiceStub} from 'src/app/testing/map-testing/drawing-symbol-service.stub';

describe('Gb3PrintService', () => {
  let service: Gb3PrintService;
  let timeService: TimeService;
  let httpClient: HttpClient;
  let configService: ConfigService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        Gb3PrintService,
        provideMockStore(),
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        {provide: DRAWING_SYMBOLS_SERVICE, useClass: DrawingSymbolServiceStub},
      ],
    });
    service = TestBed.inject(Gb3PrintService);
    httpClient = TestBed.inject(HttpClient);
    configService = TestBed.inject(ConfigService);
    timeService = TestBed.inject(TIME_SERVICE);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('create print job', () => {
    const printCreationMock: PrintCreation = {
      reportType: 'standard',
      format: 'tschif',
      reportLayout: 'mobile',
      reportOrientation: 'portrait',
      attributes: {
        reportTitle: 'Passierschein a38',
        userTitle: 'Haus, das Verrückte macht',
        userComment: 'Die Spinnen, die Römer',
        showLegend: true,
      },
      map: {
        dpi: 9001,
        rotation: 42,
        scale: 123456789,
        center: [12.3, 45.6],
        mapItems: [
          {
            type: 'WMS',
            mapTitle: 'karte 1',
            customParams: {
              format: 'image/png; mode=8bit',
              transparent: true,
              dynamicStringParams: {
                myCustomParamOne: 'myCustomValue',
              },
            },
            background: false,
            layers: ['gott', 'würfelt', 'nicht'],
            url: 'url 1',
            opacity: 0.666,
          },
          {
            type: 'WMS',
            mapTitle: 'karte 2',
            background: false,
            layers: ['holla', 'die', 'waldfee'],
            url: 'url 2',
            opacity: 1,
          },
          {
            type: 'WMS',
            mapTitle: 'karte 3',
            background: false,
            layers: ['yolo'],
            url: 'url 3',
            opacity: 1,
          },
          {
            type: 'WMS',
            mapTitle: 'karte 4',
            background: true,
            layers: [],
            url: 'url 4',
            opacity: 1,
          },
        ],
      },
    };

    const printCreationMockWithEmptyVectorItem: PrintCreation = {
      ...printCreationMock,
      map: {
        ...printCreationMock.map,
        mapItems: [
          {
            type: 'Vector',
            geojson: {
              type: 'FeatureCollection',
              features: [],
            },
            styles: {},
          },
          ...printCreationMock.map.mapItems,
        ],
      },
    };

    const transformedPrintCreationMock: PrintNew = {
      format: 'tschif',
      report: 'mobile hoch',
      attributes: {
        report_title: 'Passierschein a38',
        user_title: 'Haus, das Verrückte macht',
        user_comment: 'Die Spinnen, die Römer',
        show_legend: true,
      },
      map: {
        dpi: 9001,
        rotation: 42,
        scale: 123456789,
        center: [12.3, 45.6],
        layers: [
          {
            type: 'WMS',
            map_title: 'karte 1',
            custom_params: {
              format: 'image/png; mode=8bit',
              transparent: true,
              myCustomParamOne: 'myCustomValue',
            },
            background: false,
            layers: ['gott', 'würfelt', 'nicht'],
            url: 'url 1',
            opacity: 0.666,
          },
          {
            type: 'WMS',
            map_title: 'karte 2',
            custom_params: undefined,
            background: false,
            layers: ['holla', 'die', 'waldfee'],
            url: 'url 2',
            opacity: 1,
          },
          {
            type: 'WMS',
            map_title: 'karte 3',
            custom_params: undefined,
            background: false,
            layers: ['yolo'],
            url: 'url 3',
            opacity: 1,
          },
          {
            type: 'WMS',
            map_title: 'karte 4',
            custom_params: undefined,
            background: true,
            layers: [],
            url: 'url 4',
            opacity: 1,
          },
        ],
      },
    };

    const printResponseMock: PrintCreateData = {report_url: 'result url mock'};

    it('should transform and send print jobs', () => {
      const postCallSpy = vi.spyOn(httpClient, 'post').mockReturnValue(of(printResponseMock));

      service.createPrintJob(printCreationMock).subscribe((response) => {
        expect(response.reportUrl).toBe(printResponseMock.report_url);
        expect(postCallSpy).toHaveBeenCalledTimes(1);
        expect(postCallSpy).toHaveBeenCalledWith(
          `${configService.apiConfig.gb2Api.baseUrl}/${configService.apiConfig.gb2Api.version}/print`,
          transformedPrintCreationMock,
          {
            headers: undefined,
          },
        );
      });
    });

    it('should filter out empty vector items when transforming and sending print jobs', () => {
      const postCallSpy = vi.spyOn(httpClient, 'post').mockReturnValue(of(printResponseMock));

      service.createPrintJob(printCreationMockWithEmptyVectorItem).subscribe((response) => {
        expect(response.reportUrl).toBe(printResponseMock.report_url);
        expect(postCallSpy).toHaveBeenCalledTimes(1);
        expect(postCallSpy).toHaveBeenCalledWith(
          `${configService.apiConfig.gb2Api.baseUrl}/${configService.apiConfig.gb2Api.version}/print`,
          transformedPrintCreationMock,
          {
            headers: undefined,
          },
        );
      });
    });
  });

  describe('printLegend', () => {
    it('sends the printLegend request correctly', () => {
      const mockResponse: PrintCreateData = {report_url: 'https://www.example.com'};
      const postCallSpy = vi.spyOn(httpClient, 'post').mockReturnValue(of(mockResponse));
      const items: PrintableOverlayItem[] = [{topic: 'Legolas', layers: ['Has a mighty bow', 'And surfs on a shield']}];

      service.printLegend(items).subscribe((response) => {
        expect(response.reportUrl).toBe(mockResponse.report_url);
        expect(postCallSpy).toHaveBeenCalledTimes(1);
        expect(postCallSpy).toHaveBeenCalledWith(
          `${configService.apiConfig.gb2Api.baseUrl}/${configService.apiConfig.gb2Api.version}/print/legend`,
          {legend_topics: items},
          {
            headers: undefined,
          },
        );
      });
    });
  });

  describe('printFeatureInfo', () => {
    it('sends the printFeatureInfo request correctly', () => {
      const mockResponse: PrintCreateData = {report_url: 'https://www.example.com'};
      const postCallSpy = vi.spyOn(httpClient, 'post').mockReturnValue(of(mockResponse));
      const mockQueryLocation: FeatureInfoQueryLocation = {x: 1337, y: 9001};
      const items: PrintableOverlayItem[] = [{topic: 'Legolas', layers: ['Has a mighty bow', 'And surfs on a shield']}];

      service.printFeatureInfo(items, mockQueryLocation.x!, mockQueryLocation.y!).subscribe((response) => {
        expect(response.reportUrl).toBe(mockResponse.report_url);
        expect(postCallSpy).toHaveBeenCalledTimes(1);
        expect(postCallSpy).toHaveBeenCalledWith(
          `${configService.apiConfig.gb2Api.baseUrl}/${configService.apiConfig.gb2Api.version}/print/feature_info`,
          {
            query_topics: items,
            x: mockQueryLocation.x,
            y: mockQueryLocation.y,
          },
          {
            headers: undefined,
          },
        );
      });
    });
  });

  describe('createPrintCreation', () => {
    const createPrintData = (activeBasemapId: string): PrintData => ({
      reportType: 'standard',
      format: 'pdf',
      reportLayout: 'A4',
      reportOrientation: 'portrait',
      title: '',
      comment: '',
      showLegend: true,
      scale: 1000,
      dpi: 300,
      mapScale: 1000,
      rotation: 0,
      mapCenter: {x: 0, y: 0},
      activeBasemapId,
      activeMapItems: [],
      drawings: [],
    });

    it('prints only the WMS equivalent for a WMTS-backed basemap', () => {
      const basemapConfigService = TestBed.inject(BasemapConfigService);
      vi.spyOn(basemapConfigService, 'availableBasemaps', 'get').mockReturnValue([
        {
          id: 'swissimage',
          type: 'wms',
          relativeImagePath: 'swissimage.webp',
          title: 'Swissimage',
          url: 'https://maps.example.com/imagery',
          srsId: 2056,
          layers: [{name: 'grenzen'}, {name: 'gemeindegrenzen'}],
          wmtsBackground: {
            url: 'https://wmts.example.com/capabilities',
            activeLayer: {id: 'imagery'},
            wmsEquivalent: {
              url: 'https://maps.example.com/imagery',
              layers: [{name: 'ortho'}],
            },
          },
        },
      ]);

      const result = service.createPrintCreation(createPrintData('swissimage'));

      expect(result.map.mapItems).toEqual([
        {
          type: 'WMS',
          mapTitle: 'Swissimage (background)',
          layers: ['ortho'],
          url: 'https://maps.example.com/imagery',
          opacity: 1,
          background: true,
        },
      ]);
      expect(result.attributes.showLegend).toBe(true);
    });

    it('prints the orthophoto layer from the Luftbild WMS equivalent', () => {
      const basemapConfigService = TestBed.inject(BasemapConfigService);
      vi.spyOn(basemapConfigService, 'availableBasemaps', 'get').mockReturnValue([
        {
          id: 'areorthobackgroundzh',
          type: 'wms',
          relativeImagePath: 'areorthobackgroundzh.webp',
          title: 'Luftbild',
          url: 'https://maps.example.com/ortho',
          srsId: 2056,
          layers: [{name: 'grenzen'}, {name: 'gemeindegrenzen'}],
          wmtsBackground: {
            url: 'https://wmts.example.com/ortho',
            activeLayer: {id: 'ortho_aktuell'},
            wmsEquivalent: {
              url: 'https://maps.example.com/ortho-equivalent',
              layers: [{name: 'ortho_zh_aktuell'}, {name: 'grenzen'}, {name: 'gemeindegrenzen'}],
            },
          },
        },
      ]);

      const result = service.createPrintCreation(createPrintData('areorthobackgroundzh'));

      expect(result.map.mapItems).toEqual([
        {
          type: 'WMS',
          mapTitle: 'Luftbild (background)',
          layers: ['ortho_zh_aktuell', 'grenzen', 'gemeindegrenzen'],
          url: 'https://maps.example.com/ortho-equivalent',
          opacity: 1,
          background: true,
        },
      ]);
    });

    it('prints the WMS equivalent when the basemap itself has no WMS URL or layers', () => {
      const basemapConfigService = TestBed.inject(BasemapConfigService);
      vi.spyOn(basemapConfigService, 'availableBasemaps', 'get').mockReturnValue([
        {
          id: 'arewildbackgroundzh',
          type: 'wms',
          relativeImagePath: 'arewildbackgroundzh.webp',
          title: 'Historische Karte J. Wild (~1850)',
          url: '',
          srsId: 2056,
          layers: [],
          wmtsBackground: {
            url: 'https://wmts.example.com/wild',
            activeLayer: {id: 'wildkarte'},
            wmsEquivalent: {
              url: 'https://maps.example.com/wild',
              layers: [{name: 'wild'}],
            },
          },
        },
      ]);

      const result = service.createPrintCreation(createPrintData('arewildbackgroundzh'));

      expect(result.map.mapItems).toEqual([
        {
          type: 'WMS',
          mapTitle: 'Historische Karte J. Wild (~1850) (background)',
          layers: ['wild'],
          url: 'https://maps.example.com/wild',
          opacity: 1,
          background: true,
        },
      ]);
    });

    it('creates a PrintCreation object from given parameters', () => {
      vi.spyOn(UuidUtils, 'createUuid').mockReturnValue('not-a-real-uuid');
      const basemapConfigService = TestBed.inject(BasemapConfigService);
      vi.spyOn(basemapConfigService, 'availableBasemaps', 'get').mockReturnValue([
        {
          type: 'wms',
          id: 'test-basemap',
          title: 'test-basemap-title',
          url: 'https://test-basemap.com',
          layers: [{name: 'layer0_test-basemap'}, {name: 'layer1_test-basemap'}],
        } as Basemap,
      ]);
      const dateFormat = 'YYYY-MM-DD';
      const minimumDate = timeService.createUTCDateFromString('2000-02-01', dateFormat);
      const maximumDate = timeService.createUTCDateFromString('2020-02-01', dateFormat);
      const minimumDateString = timeService.getDateAsUTCString(minimumDate, dateFormat);
      const maximumDateString = timeService.getDateAsUTCString(maximumDate, dateFormat);
      const alwaysMaxRange = false;
      const range = 'P1Y';
      const minimalRange = undefined;
      const timeSliderConfiguration: TimeSliderConfiguration = {
        name: 'mockTimeSlider',
        dateFormat: dateFormat,
        minimumDate: minimumDateString,
        maximumDate: maximumDateString,
        alwaysMaxRange: alwaysMaxRange,
        range: range,
        minimalRange: minimalRange,
        sourceType: 'parameter',
        source: {
          startRangeParameter: 'filter_von',
          endRangeParameter: 'filter_bis',
          layerIdentifiers: [],
        },
      };

      const mockItem = createGb2WmsMapItemMock(
        'map with timeSlider',
        1,
        true,
        1,
        'uuid',
        false,
        {
          start: minimumDate,
          end: maximumDate,
        },
        [],
        timeSliderConfiguration,
      );

      const printData: PrintData = {
        reportType: 'standard',
        format: 'rom',
        reportLayout: 'A3',
        reportOrientation: 'portrait',
        title: 'Asterix & Obelix',
        comment: 'Die Spinnen, die Römer',
        showLegend: true,
        scale: 666,
        dpi: 1337,
        rotation: 420,
        activeBasemapId: 'test-basemap',
        mapScale: 1,
        activeMapItems: [
          createGb2WmsMapItemMock('visible map #1', 2),
          createGb2WmsMapItemMock('invisible map #2', 1, false),
          createDrawingMapItemMock(UserDrawingLayer.Drawings),
          createGb2WmsMapItemMock('visible map #3', 4),
          createExternalWmsMapItemMock('https://www.example.com/wms', 'visible map #4', []),
          createGb2WmsMapItemMock('map with filter', 1, true, 1, 'uuid', false, undefined, [
            {
              name: 'Test Filter',
              parameter: 'test_filter',
              description: 'A Filter',
              filterValues: [
                {name: 'first', isActive: false, values: ['some', 'value']},
                {name: 'second', isActive: true, values: ['other', 'values']},
              ],
            },
          ]),
          mockItem,
        ],
        mapCenter: {x: 900, y: 1},
        drawings: [
          {
            id: 'not-a-real-uuid',
            labelText: 'style me up',
            source: UserDrawingLayer.Drawings,
            properties: {style: {type: 'point'}},
          } as Gb3StyledInternalDrawingRepresentation,
        ],
      };

      const result = service.createPrintCreation(printData);

      expect(result).toEqual({
        reportType: printData.reportType,
        format: printData.format,
        reportLayout: printData.reportLayout,
        reportOrientation: printData.reportOrientation,
        attributes: {
          reportTitle: 'map with timeSlider, map with filter, visible map #3, visible map #1',
          userTitle: printData.title,
          userComment: printData.comment,
          showLegend: printData.showLegend,
        },
        map: {
          scale: printData.scale,
          dpi: printData.dpi,
          center: [printData.mapCenter.x, printData.mapCenter.y],
          rotation: printData.rotation,
          mapItems: [
            {
              type: 'WMS',
              mapTitle: 'test-basemap-title',
              layers: ['layer0_test-basemap', 'layer1_test-basemap'], // no inversion here because this is not an active map item
              url: 'https://test-basemap.com',
              opacity: 1,
              background: true,
            },
            {
              type: 'WMS',
              mapTitle: 'map with timeSlider',
              layers: ['layer0_map with timeSlider'],
              url: 'https://map with timeSlider.com',
              opacity: 1,
              customParams: {
                format: 'image/png; mode=8bit',
                transparent: true,
                dynamicStringParams: {filter_von: '2000-02-01', filter_bis: '2020-02-01'},
              },
            },
            {
              type: 'WMS',
              mapTitle: 'map with filter',
              layers: ['layer0_map with filter'],
              url: 'https://map with filter.com',
              opacity: 1,
              customParams: {format: 'image/png; mode=8bit', transparent: true, dynamicStringParams: {test_filter: "'some','value','',''"}},
            },
            {
              type: 'WMS',
              mapTitle: 'visible map #3',
              layers: ['layer3_visible map #3', 'layer2_visible map #3', 'layer1_visible map #3', 'layer0_visible map #3'],
              url: 'https://visible map #3.com',
              opacity: 1,
              customParams: {format: 'image/png; mode=8bit', transparent: true, dynamicStringParams: {}},
            },
            {
              type: 'Vector',
              geojson: {
                type: 'FeatureCollection',
                features: [expect.objectContaining({properties: expect.objectContaining({style: 'not-a-real-uuid'})})],
              },
              styles: {
                'not-a-real-uuid': {type: 'point'},
              },
            },
            {
              type: 'WMS',
              mapTitle: 'visible map #1',
              layers: ['layer1_visible map #1', 'layer0_visible map #1'],
              url: 'https://visible map #1.com',
              opacity: 1,
              customParams: {format: 'image/png; mode=8bit', transparent: true, dynamicStringParams: {}},
            },
          ],
        },
      });
    });
  });
});
