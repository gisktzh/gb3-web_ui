import {TestBed} from '@angular/core/testing';
import {UrlUtils} from './url.utils';
import {Params, Router, UrlSegment} from '@angular/router';
import {MainPage} from '../enums/main-page.enum';

function createSegmentsFromUrl(router: Router, url: string): UrlSegment[] {
  return UrlUtils.extractUrlSegments(router.parseUrl(url));
}

describe('UrlUtils', () => {
  it('should extract URL segments from a UrlTree', () => {
    const router = TestBed.inject(Router);
    expect(UrlUtils.extractUrlSegments(router.parseUrl(''))).toEqual([]);
    expect(UrlUtils.extractUrlSegments(router.parseUrl('?argument=value'))).toEqual([]);
    expect(UrlUtils.extractUrlSegments(router.parseUrl('/'))).toEqual([]);
    expect(UrlUtils.extractUrlSegments(router.parseUrl('/first/second'))).toEqual([
      new UrlSegment('first', {}),
      new UrlSegment('second', {}),
    ]);
  });

  it('should extract the correct URL segment', () => {
    vi.spyOn(console, 'error').mockImplementation(vi.fn());

    const router = TestBed.inject(Router);
    expect(UrlUtils.extractFirstUrlSegmentPath(createSegmentsFromUrl(router, ''))).toBe('');
    expect(UrlUtils.extractFirstUrlSegmentPath(createSegmentsFromUrl(router, '?argument=value'))).toBe('');
    expect(UrlUtils.extractFirstUrlSegmentPath(createSegmentsFromUrl(router, '/'))).toBe('');
    expect(UrlUtils.extractFirstUrlSegmentPath(createSegmentsFromUrl(router, '/?argument=value'))).toBe('');
    expect(UrlUtils.extractFirstUrlSegmentPath(createSegmentsFromUrl(router, '/first/second'))).toBe('first');
    expect(UrlUtils.extractFirstUrlSegmentPath(createSegmentsFromUrl(router, '/first?argument=value'))).toBe('first');
    expect(UrlUtils.extractFirstUrlSegmentPath(createSegmentsFromUrl(router, 'first/second/third?argument=value'))).toBe('first');
    expect(UrlUtils.extractFirstUrlSegmentPath(createSegmentsFromUrl(router, '//first/second/third?argument=value'))).toBe('first');

    expect(UrlUtils.extractFirstUrlSegmentPath(createSegmentsFromUrl(router, '%ç*/*ç%&/&%//*ç%/'))).toBe('');
  });

  it('should transform an URL string into the correct MainPage enum (or undefined)', () => {
    for (const mainPageKey in MainPage) {
      const mainPage: MainPage = MainPage[mainPageKey as keyof typeof MainPage];
      expect(UrlUtils.transformStringToMainPage(mainPage)).toBe(mainPage);
    }

    expect(UrlUtils.transformStringToMainPage('notmainpage')).toBeUndefined();
    expect(UrlUtils.transformStringToMainPage(undefined)).toBeUndefined();
    expect(UrlUtils.transformStringToMainPage('maps x')).toBeUndefined();
    expect(UrlUtils.transformStringToMainPage(MainPage.Maps.toUpperCase())).toBeUndefined();
  });

  it('should extract a MainPage enum (or undefined) from an UrlTree', () => {
    const router = TestBed.inject(Router);
    for (const mainPageKey in MainPage) {
      const mainPage: MainPage = MainPage[mainPageKey as keyof typeof MainPage];
      expect(UrlUtils.extractMainPage(router.parseUrl(`/${mainPage}`))).toBe(mainPage);
    }

    expect(UrlUtils.extractMainPage(router.parseUrl('notmainpage'))).toBeUndefined();
    expect(UrlUtils.extractMainPage(router.parseUrl('maps x'))).toBeUndefined();
    expect(UrlUtils.extractMainPage(router.parseUrl(`/${MainPage.Maps.toUpperCase()}`))).toBeUndefined();
  });

  it('should compare two segment path arrays for equality', () => {
    expect(UrlUtils.areSegmentPathsEqual([], [])).toBe(true);
    expect(UrlUtils.areSegmentPathsEqual(['path01'], ['path01'])).toBe(true);
    expect(UrlUtils.areSegmentPathsEqual(['path01', 'path02'], ['path01', 'path02'])).toBe(true);

    expect(UrlUtils.areSegmentPathsEqual(['path01'], [])).toBe(false);
    expect(UrlUtils.areSegmentPathsEqual([], ['path01'])).toBe(false);
    expect(UrlUtils.areSegmentPathsEqual(['path01'], ['path02'])).toBe(false);
    expect(UrlUtils.areSegmentPathsEqual(['path01', 'path02'], ['path01'])).toBe(false);
    expect(UrlUtils.areSegmentPathsEqual(['path01'], ['path01', 'path02'])).toBe(false);
    expect(UrlUtils.areSegmentPathsEqual(['path02', 'path01'], ['path01', 'path02'])).toBe(false);
  });

  it('should compare two segment path arrays to check if the first is contained in the second', () => {
    expect(UrlUtils.containsSegmentPaths([], [])).toBe(true);
    expect(UrlUtils.containsSegmentPaths([], ['path01'])).toBe(true);
    expect(UrlUtils.containsSegmentPaths(['path01'], ['path01'])).toBe(true);
    expect(UrlUtils.containsSegmentPaths(['path01', 'path02'], ['path01', 'path02'])).toBe(true);
    expect(UrlUtils.containsSegmentPaths(['path01'], ['path01', 'path02'])).toBe(true);

    expect(UrlUtils.containsSegmentPaths(['path01'], [])).toBe(false);
    expect(UrlUtils.containsSegmentPaths(['path01'], ['path02'])).toBe(false);
    expect(UrlUtils.containsSegmentPaths(['path01', 'path02'], ['path01'])).toBe(false);
    expect(UrlUtils.containsSegmentPaths(['path02', 'path01'], ['path01', 'path02'])).toBe(false);
  });

  describe('areParamsEqual', () => {
    it('should compare two param objects with the same content and return true', () => {
      const paramsOne: Params = {
        x: '1234',
        y: 5678,
        scale: true,
        basemap: undefined,
      };
      const paramsTwo: Params = {
        scale: true,
        y: 5678,
        basemap: undefined,
        x: '1234',
      };

      expect(UrlUtils.areParamsEqual(paramsOne, paramsTwo)).toBe(true);
    });

    it('should compare two param objects with the different content length and return false', () => {
      const paramsOne: Params = {
        x: '1234',
        y: 5678,
        scale: true,
        basemap: undefined,
      };
      const paramsTwo: Params = {
        x: '1234',
        y: 5678,
        scale: true,
      };

      expect(UrlUtils.areParamsEqual(paramsOne, paramsTwo)).toBe(false);
    });

    it('should compare two param objects with the different content and return false', () => {
      const paramsOne: Params = {
        x: '1234',
        y: 5678,
        scale: true,
        basemap: undefined,
      };
      const paramsTwo: Params = {
        x: '1234',
        y: 56789,
        scale: true,
        basemap: 'undefined',
      };

      expect(UrlUtils.areParamsEqual(paramsOne, paramsTwo)).toBe(false);
    });
  });

  describe('extractUrlParamsForMapInitialization', () => {
    it('extracts and normalizes topics', () => {
      const result = UrlUtils.extractUrlParamsForMapInitialization({topics: ' topic-a,topic-b,topic-a,, topic-c '});

      expect(result.topics).toBe('topic-a,topic-b,topic-c');
    });

    it('uses the last topics parameter occurrence', () => {
      const result = UrlUtils.extractUrlParamsForMapInitialization({topics: ['old-topic', 'new-topic,new-topic']});

      expect(result.topics).toBe('new-topic');
    });

    it('distinguishes a missing topics parameter from an empty one', () => {
      expect(UrlUtils.extractUrlParamsForMapInitialization({}).topics).toBeUndefined();
      expect(UrlUtils.extractUrlParamsForMapInitialization({topics: ''}).topics).toBe('');
    });

    it('only accepts circle as marker value', () => {
      expect(UrlUtils.extractUrlParamsForMapInitialization({marker: 'circle'}).marker).toBe('circle');
      expect(UrlUtils.extractUrlParamsForMapInitialization({marker: 'some-other-marker'}).marker).toBeUndefined();
      expect(UrlUtils.extractUrlParamsForMapInitialization({marker: ''}).marker).toBeUndefined();
      expect(UrlUtils.extractUrlParamsForMapInitialization({}).marker).toBeUndefined();
    });
  });

  describe('parseCoordinateParam', () => {
    it('parses numeric strings and numbers', () => {
      expect(UrlUtils.parseCoordinateParam('2683000.5')).toBe(2683000.5);
      expect(UrlUtils.parseCoordinateParam(1248000)).toBe(1248000);
    });

    it.each([undefined, null, '', '  ', 'abc', 'NaN', 'Infinity', '-Infinity'])('returns undefined for %s', (value) => {
      expect(UrlUtils.parseCoordinateParam(value)).toBeUndefined();
    });
  });

  describe('resolveTopicIds', () => {
    it('returns an empty result with hasTopicParameter false if both parameters are undefined', () => {
      expect(UrlUtils.resolveTopicIds(undefined, undefined)).toEqual({hasTopicParameter: false, topicIds: []});
    });

    it('returns the topics ids if only topics is set', () => {
      expect(UrlUtils.resolveTopicIds('a,b', undefined)).toEqual({hasTopicParameter: true, topicIds: ['a', 'b']});
    });

    it('returns the initialMapIds ids if only initialMapIds is set', () => {
      expect(UrlUtils.resolveTopicIds(undefined, 'x')).toEqual({hasTopicParameter: true, topicIds: ['x']});
    });

    it('merges topics and initialMapIds if both are set', () => {
      expect(UrlUtils.resolveTopicIds('a', 'x')).toEqual({hasTopicParameter: true, topicIds: ['a', 'x']});
    });

    it('merges initialMapIds into an explicitly empty topics parameter instead of treating it as authoritative', () => {
      expect(UrlUtils.resolveTopicIds('', 'x')).toEqual({hasTopicParameter: true, topicIds: ['x']});
    });

    it('returns hasTopicParameter true and an empty topicIds list if topics is empty and initialMapIds is undefined', () => {
      expect(UrlUtils.resolveTopicIds('', undefined)).toEqual({hasTopicParameter: true, topicIds: []});
    });

    it('trims whitespace around ids', () => {
      expect(UrlUtils.resolveTopicIds(' topic-a , topic-b ', undefined)).toEqual({
        hasTopicParameter: true,
        topicIds: ['topic-a', 'topic-b'],
      });
    });

    it('de-duplicates ids across the merge boundary while preserving order (topics first, then initialMapIds)', () => {
      expect(UrlUtils.resolveTopicIds('a,b', 'b,c')).toEqual({hasTopicParameter: true, topicIds: ['a', 'b', 'c']});
    });
  });
});
