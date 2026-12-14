/**
 * Exposes route params that can be used to build routes and to access parameters in a unified way.
 */
export class RouteParamConstants {
  /** An identifier for a given resource, e.g. /data/items/123, where 123 is the identifier */
  public static readonly RESOURCE_IDENTIFIER = 'id';
  public static readonly SHARE_LINK_ID_SESSION_STORAGE_KEY = 'pendingShareLinkId';
  public static readonly SHARE_LINK_OVERWRITTEN_X_SESSION_STORAGE_KEY = 'shareLinkOverwrittenX';
  public static readonly SHARE_LINK_OVERWRITTEN_Y_SESSION_STORAGE_KEY = 'shareLinkOverwrittenY';
  public static readonly SHARE_LINK_OVERWRITTEN_SCALE_SESSION_STORAGE_KEY = 'shareLinkOverwrittenScale';
  public static readonly SHARE_LINK_OVERWRITTEN_BASEMAP_SESSION_STORAGE_KEY = 'shareLinkOverwrittenBasemapId';
}
