import {
  getCssClassDimensions,
  getSystemColorScheme,
  listenSystemColorSchemeChange,
  removeListenerSystemColorSchemeChange,
  getPageBreakpoints,
  resetBreakpointsCache,
} from '~/lib/utils/css_utils';

describe('getCssClassDimensions', () => {
  const mockDimensions = { width: 1, height: 2 };
  let actual;

  beforeEach(() => {
    jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(mockDimensions);
    actual = getCssClassDimensions('foo bar');
  });

  it('returns the measured width and height', () => {
    expect(actual).toEqual(mockDimensions);
  });

  it('measures an element with the given classes', () => {
    expect(Element.prototype.getBoundingClientRect).toHaveBeenCalledTimes(1);

    const [tempElement] = Element.prototype.getBoundingClientRect.mock.contexts;
    expect([...tempElement.classList]).toEqual(['foo', 'bar']);
  });
});

describe('getSystemColorScheme', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.matchMedia = jest.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(), // Deprecated
      removeListener: jest.fn(), // Deprecated
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
  });

  afterAll(() => {
    window.matchMedia = originalMatchMedia;
  });

  it.each`
    colorScheme   | matchesOutput
    ${'gl-dark'}  | ${true}
    ${'gl-light'} | ${false}
  `('returns $colorScheme scheme for gl-system', ({ colorScheme, matchesOutput }) => {
    window.gon.user_color_mode = 'gl-system';
    window.matchMedia.mockReturnValue({ matches: matchesOutput });
    expect(getSystemColorScheme()).toBe(colorScheme);
  });

  it.each(['gl-dark', 'gl-light'])(`returns %s scheme for NON gl-system`, (colorScheme) => {
    window.gon.user_color_mode = colorScheme;
    expect(getSystemColorScheme()).toBe(colorScheme);
  });
});

describe('listenSystemColorSchemeChange', () => {
  const originalMatchMedia = window.matchMedia;
  let mockMedia;

  beforeEach(() => {
    mockMedia = {
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
    window.matchMedia = jest.fn().mockReturnValue(mockMedia);
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('adds event listener for color scheme changes', () => {
    const callback = jest.fn();
    listenSystemColorSchemeChange(callback);

    expect(window.matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
    expect(mockMedia.addEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('calls callback with correct color scheme on change', () => {
    const callback = jest.fn();
    listenSystemColorSchemeChange(callback);

    const changeListener = mockMedia.addEventListener.mock.calls[0][1];

    changeListener({ matches: true });
    expect(callback).toHaveBeenCalledWith('gl-dark');

    changeListener({ matches: false });
    expect(callback).toHaveBeenCalledWith('gl-light');
  });

  it('removes the same listener from the original media query', () => {
    const callback = jest.fn();
    listenSystemColorSchemeChange(callback);
    window.matchMedia.mockReturnValue({ removeEventListener: jest.fn() });
    removeListenerSystemColorSchemeChange(callback);

    const addedListener = mockMedia.addEventListener.mock.calls[0][1];
    expect(mockMedia.removeEventListener).toHaveBeenCalledWith('change', addedListener);
  });

  it('subscribes a callback once and allows it to subscribe again after removal', () => {
    const callback = jest.fn();
    listenSystemColorSchemeChange(callback);
    listenSystemColorSchemeChange(callback);
    expect(mockMedia.addEventListener).toHaveBeenCalledTimes(1);

    removeListenerSystemColorSchemeChange(callback);
    listenSystemColorSchemeChange(callback);
    expect(mockMedia.addEventListener).toHaveBeenCalledTimes(2);
  });

  it('only removes the event listener for the given callback', () => {
    const firstCallback = jest.fn();
    const secondCallback = jest.fn();
    listenSystemColorSchemeChange(firstCallback);
    listenSystemColorSchemeChange(secondCallback);
    removeListenerSystemColorSchemeChange(firstCallback);

    expect(mockMedia.removeEventListener).toHaveBeenCalledTimes(1);
    expect(mockMedia.removeEventListener).toHaveBeenCalledWith(
      'change',
      mockMedia.addEventListener.mock.calls[0][1],
    );
  });

  it('does not remove an event listener for a callback that was not registered', () => {
    removeListenerSystemColorSchemeChange(jest.fn());

    expect(mockMedia.removeEventListener).not.toHaveBeenCalled();
  });
});

describe('getPageBreakpoints', () => {
  let mockMedia;
  let getComputedStyleSpy;

  beforeEach(() => {
    mockMedia = {
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
    window.matchMedia = jest.fn().mockReturnValue(mockMedia);

    getComputedStyleSpy = jest.spyOn(window, 'getComputedStyle').mockReturnValue({
      getPropertyValue: jest.fn((prop) => {
        const breakpoints = {
          '--breakpoint-md': '768px',
          '--breakpoint-lg': '992px',
          '--breakpoint-xl': '1200px',
        };
        return breakpoints[prop] || '0px';
      }),
    });
  });

  afterEach(() => {
    getComputedStyleSpy.mockRestore();
    resetBreakpointsCache();
  });

  it('returns breakpoint media queries with short names', () => {
    const breakpoints = getPageBreakpoints();

    expect(breakpoints).toEqual({
      compact: mockMedia,
      intermediate: mockMedia,
      wide: mockMedia,
      narrow: mockMedia,
    });
  });

  it('generates correct media queries for each breakpoint', () => {
    getPageBreakpoints();

    expect(window.matchMedia).toHaveBeenCalledTimes(4);
    expect(window.matchMedia).toHaveBeenNthCalledWith(1, '(max-width: 767px)');
    expect(window.matchMedia).toHaveBeenNthCalledWith(
      2,
      '(min-width: 768px) and (max-width: 1199px)',
    );
    expect(window.matchMedia).toHaveBeenNthCalledWith(3, '(min-width: 1200px)');
    expect(window.matchMedia).toHaveBeenNthCalledWith(4, '(max-width: 991px)');
  });
});
