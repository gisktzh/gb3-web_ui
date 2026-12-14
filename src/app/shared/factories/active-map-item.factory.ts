import {FilterConfiguration, Map, MapLayer} from '../interfaces/topic.interface';
import {Gb2WmsActiveMapItem} from '../../map/models/implementations/gb2-wms.model';
import {DrawingActiveMapItem} from '../../map/models/implementations/drawing.model';
import {DrawingLayer, DrawingLayerPrefix, InternalDrawingLayer, UserDrawingLayer} from '../enums/drawing-layer.enum';
import {ExternalKmlLayer, ExternalWmsLayer} from '../interfaces/external-layer.interface';
import {ExternalWmsActiveMapItem} from '../../map/models/implementations/external-wms.model';
import {ExternalKmlActiveMapItem} from '../../map/models/implementations/external-kml.model';
import {TimeExtent} from '../../map/interfaces/time-extent.interface';
import {produce} from 'immer';

export class ActiveMapItemFactory {
  public static createTemporaryGb2WmsMapItem(
    map: Map,
    layer?: MapLayer,
    visible?: boolean,
    opacity?: number,
    timeExtent?: TimeExtent,
    attributeFilters?: FilterConfiguration[],
  ): Gb2WmsActiveMapItem {
    return ActiveMapItemFactory.createGb2WmsMapItem(map, layer, visible, opacity, timeExtent, attributeFilters, true);
  }

  public static createGb2WmsMapItem(
    map: Map,
    layer?: MapLayer,
    visible?: boolean,
    opacity?: number,
    timeExtent?: TimeExtent,
    attributeFilters?: FilterConfiguration[],
    isTemporary?: boolean,
  ): Gb2WmsActiveMapItem {
    if (opacity === undefined) {
      opacity = map.opacity;
    }
    const activeMapItem = new Gb2WmsActiveMapItem(map, layer, visible, opacity, timeExtent, attributeFilters, isTemporary);
    if (activeMapItem.isSingleLayer) {
      return produce(activeMapItem, (draft) => {
        draft.settings.layers[0].visible = true;
      });
    }

    return activeMapItem;
  }

  public static createDrawingMapItem(
    id: DrawingLayer,
    prefix: DrawingLayerPrefix,
    visible?: boolean,
    opacity?: number,
  ): DrawingActiveMapItem {
    let title: string;
    switch (id) {
      case UserDrawingLayer.Drawings:
        title = 'Zeichnungen';
        break;
      case UserDrawingLayer.Measurements:
        title = 'Messungen';
        break;
      case InternalDrawingLayer.FeatureHighlight:
        title = 'Feature Highlight';
        break;
      case InternalDrawingLayer.FeatureQueryLocation:
        title = 'Feature Query Location';
        break;
      case InternalDrawingLayer.LocatePosition:
        title = 'Locate Position';
        break;
      case InternalDrawingLayer.PrintPreview:
        title = 'Print Preview';
        break;
      case InternalDrawingLayer.Selection:
        title = 'Selection';
        break;
      case InternalDrawingLayer.StatisticsArea:
        title = 'Statistics Area';
        break;
      case InternalDrawingLayer.StatisticsHighlight:
        title = 'Statistics Highlight';
        break;
      case InternalDrawingLayer.ElevationProfile:
        title = 'Elevation Profiles';
        break;
      case InternalDrawingLayer.SearchResultHighlight:
        title = 'Search Result Highlight';
        break;
      case InternalDrawingLayer.UrlMarker:
        title = 'URL Marker';
        break;
    }

    return new DrawingActiveMapItem(title, prefix, id, visible, opacity);
  }

  public static createExternalWmsMapItem(
    url: string,
    title: string,
    layers: ExternalWmsLayer[],
    imageFormat: string | undefined,
    visible?: boolean,
    opacity?: number,
  ): ExternalWmsActiveMapItem {
    return new ExternalWmsActiveMapItem(url, title, layers, imageFormat, visible, opacity);
  }

  public static createExternalKmlMapItem(
    url: string,
    title: string,
    layers: ExternalKmlLayer[],
    visible?: boolean,
    opacity?: number,
  ): ExternalKmlActiveMapItem {
    return new ExternalKmlActiveMapItem(url, title, layers, visible, opacity);
  }
}
