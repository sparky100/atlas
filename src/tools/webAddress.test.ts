import { describe, expect, it } from 'vitest';
import { webAddress } from './webAddress';

describe('webAddress', () => {
  it('accepts http and https addresses', () => {
    expect(webAddress('https://www.esri.com/en-us/industries/fire-rescue-ems')).toBe('https://www.esri.com/en-us/industries/fire-rescue-ems');
    expect(webAddress('  http://example.com ')).toBe('http://example.com/');
  });
  it('refuses empty, unfinished and other kinds of address', () => {
    for (const bad of ['', '   ', null, undefined, 'www.esri.com', 'https://', 'javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'https://a b.com', 'SharePoint › Business cases']) {
      expect(webAddress(bad)).toBeNull();
    }
  });
});
