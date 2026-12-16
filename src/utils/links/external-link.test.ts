import { redirectExternalLink } from './external-link';

const BLOCKED = [
  'zeogloo://movement-form-modal',
  'zeogloo://movement-form-modal?id=3',
  'zeogloo://(app)/movement-form-modal?id=3',
  'zeogloo://movement%2Dform-modal?id=3',
  'zeogloo://agent-chat-modal',
  'zeogloo://gastos',
  '/gastos',
  'zeogloo://?screen=movement-form-modal&id=3',
  'zeogloo:///?id=3',
  'zeogloo://#/movement-form-modal',
  'exp+zeogloo://movement-form-modal',
  'https://example.com/',
];

describe('redirectExternalLink', () => {
  it.each(['/', 'zeogloo://', 'zeogloo:///'])('opens Home for %p, launching the app or not', (path) => {
    expect(redirectExternalLink({ path, initial: true })).toBe('/');
    expect(redirectExternalLink({ path, initial: false })).toBe('/');
  });

  it.each(BLOCKED)('opens Home instead of %p when it launches the app', (path) => {
    expect(redirectExternalLink({ path, initial: true })).toBe('/');
  });

  it.each(BLOCKED)('ignores %p while the app is running', (path) => {
    expect(redirectExternalLink({ path, initial: false })).toBe('');
  });
});
