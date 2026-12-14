import {Basemap} from '../interfaces/basemap.interface';
import {DrawingLayerPrefix} from '../enums/drawing-layer.enum';
import {OerebMaps} from './oereb-maps.config';

/**
 * A list of all available basemaps.
 * The order matters: the first item in this list will be shown on the left-hand side of the basemap widget.
 */
export const defaultBasemaps: Basemap[] = [
  {
    id: `${DrawingLayerPrefix.Internal}blank`,
    type: 'blank',
    title: 'Kein Hintergrund',
  },
  {
    id: 'areosmbackgroundzh',
    type: 'wms',
    relativeImagePath: 'assets/images/basemaps/areosmbackgroundzh.webp',
    url: 'https://maps.zh.ch/wms/AREOSMBackgroundZH',
    title: 'Situationsplan',
    srsId: 2056,
    layers: [
      {
        name: 'osm_mundial_terrestris',
      },
      {
        name: 'ch_osm_niveau_3',
      },
      {
        name: 'grenzen',
      },
      {
        name: 'gemeindegrenzen',
      },
    ],
  },
  {
    id: 'areavbackgroundzh',
    type: 'wms',
    relativeImagePath: 'assets/images/basemaps/areavbackgroundzh.webp',
    url: 'https://maps.zh.ch/wms/AREAVBackgroundZH',
    title: 'Amtliche Vermessung',
    srsId: 2056,
    layers: [
      {
        name: 'wald',
      },
      {
        name: 'seen',
      },
      {
        name: 'grenzen',
      },
      {
        name: 'gemeindegrenzen',
      },
      {
        name: 'lk500',
      },
      {
        name: 'lk200',
      },
      {
        name: 'lk100',
      },
      {
        name: 'lk50',
      },
      {
        name: 'lk25',
      },
      {
        name: 'up8',
      },
      {
        name: 'LCSF',
      },
      {
        name: 'SOSF',
      },
      {
        name: 'SOLI',
      },
      {
        name: 'LOCPOS',
      },
      {
        name: 'HADR',
      },
      {
        name: 'LNNA',
      },
      {
        name: 'LNNA_Ortsname',
      },
      {
        name: 'OSNR_liegenschaften',
      },
      {
        name: 'RESF',
      },
      {
        name: 'MBSF',
      },
      {
        name: 'TBLI',
      },
      {
        name: 'OSBP',
      },
      {
        name: 'TBBP',
      },
    ],
    defaultForTopics: OerebMaps,
  },
  {
    id: 'aredtmbackgroundzh',
    type: 'wms',
    relativeImagePath: 'assets/images/basemaps/aredtmbackgroundzh.webp',
    url: 'https://maps.zh.ch/wms/AREDTMBackgroundZH',
    title: 'Gelände',
    srsId: 2056,
    layers: [
      {
        name: 'grenzen',
      },
      {
        name: 'gemeindegrenzen',
      },
    ],
    wmtsBackground: {
      url: 'https://tiles-eu1.arcgis.com/qZ9zWirz3ZQaYxKs/arcgis/rest/services/hillshade_dtm_2022/MapServer/WMTS/1.0.0/WMTSCapabilities.xml',
      activeLayer: {
        id: 'hillshade_dtm_2022',
      },
      wmsEquivalent: {
        url: 'https://maps.zh.ch/wms/AREDTMBackgroundZH',
        layers: [
          {
            name: 'dtm_zh_aktuell',
          },
          {
            name: 'grenzen',
          },
          {
            name: 'gemeindegrenzen',
          },
        ],
      },
    },
  },
  {
    id: 'areorthobackgroundzh',
    type: 'wms',
    relativeImagePath: 'assets/images/basemaps/areorthobackgroundzh.webp',
    url: 'https://maps.zh.ch/wms/AREOrthoBackgroundZH',
    title: 'Luftbild',
    srsId: 2056,
    layers: [
      {
        name: 'grenzen',
      },
      {
        name: 'gemeindegrenzen',
      },
    ],
    wmtsBackground: {
      url: 'https://tiles-eu1.arcgis.com/qZ9zWirz3ZQaYxKs/arcgis/rest/services/ortho_aktuell/MapServer/WMTS/1.0.0/WMTSCapabilities.xml',
      activeLayer: {
        id: 'ortho_aktuell',
      },
      wmsEquivalent: {
        url: 'https://maps.zh.ch/wms/AREOrthoBackgroundZH',
        layers: [
          {
            name: 'ortho_zh_aktuell',
          },
          {
            name: 'grenzen',
          },
          {
            name: 'gemeindegrenzen',
          },
        ],
      },
    },
  },
  {
    id: 'arewildbackgroundzh',
    type: 'wms',
    relativeImagePath: 'assets/images/basemaps/arewildbackgroundzh.webp',
    url: '',
    title: 'Historische Karte J. Wild (~1850)',
    srsId: 2056,
    layers: [],
    wmtsBackground: {
      url: 'https://tiles-eu1.arcgis.com/qZ9zWirz3ZQaYxKs/arcgis/rest/services/wildkarte/MapServer/WMTS/1.0.0/WMTSCapabilities.xml',
      activeLayer: {
        id: 'wildkarte',
      },
      wmsEquivalent: {
        url: 'https://maps.zh.ch/wms/AREWildBackgroundZH',
        layers: [
          {
            name: 'wild',
          },
        ],
      },
    },
  },
  {
    id: 'arelkbackgroundswzh',
    type: 'wms',
    relativeImagePath: 'assets/images/basemaps/arelkbackgroundswzh.webp',
    url: 'https://maps.zh.ch/wms/ARElkBackgroundSWZH',
    title: 'Basiskarte schwarz-weiss',
    srsId: 2056,
    layers: [
      {
        name: 'wald',
      },
      {
        name: 'seen',
      },
      {
        name: 'kantonsgrenzen_sw',
      },
      {
        name: 'grenzen',
      },
      {
        name: 'gemeindegrenzen',
      },
      {
        name: 'lk500',
      },
      {
        name: 'lk200',
      },
      {
        name: 'lk100',
      },
      {
        name: 'lk50',
      },
      {
        name: 'lk25',
      },
      {
        name: 'up8',
      },
      {
        name: 'up24',
      },
    ],
  },
  {
    id: 'arelkbackgroundzh',
    type: 'wms',
    relativeImagePath: 'assets/images/basemaps/arelkbackgroundzh.webp',
    url: 'https://maps.zh.ch/wms/ARElkBackgroundZH',
    title: 'Basiskarte',
    srsId: 2056,
    layers: [
      {
        name: 'wald',
      },
      {
        name: 'seen',
      },
      {
        name: 'kantonsgrenzen_sw',
      },
      {
        name: 'grenzen',
      },
      {
        name: 'gemeindegrenzen',
      },
      {
        name: 'lk500',
      },
      {
        name: 'lk200',
      },
      {
        name: 'lk100',
      },
      {
        name: 'lk50',
      },
      {
        name: 'lk25',
      },
      {
        name: 'up8',
      },
      {
        name: 'up24',
      },
    ],
  },
];

export const defaultBasemap = defaultBasemaps[7];
