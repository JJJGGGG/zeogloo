// The package's `browser` field points to a build that exports nothing under Metro, so amount-words.ts imports
// the self-contained `main` build directly; this gives it the package's own types.
declare module '@microsoft/recognizers-text-number/dist/recognizers-text-number.umd.js' {
  export * from '@microsoft/recognizers-text-number';
}
