// Expo Router finds the hook by its export name, so a rename would turn the link block off without an error.
import { redirectSystemPath } from '@/app/+native-intent';
import { redirectExternalLink } from '@/utils/links/external-link';

it('sends the links from outside the app through redirectExternalLink', () => {
  expect(redirectSystemPath).toBe(redirectExternalLink);
});
