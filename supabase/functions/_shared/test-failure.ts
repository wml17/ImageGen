export const TEST_FAILURE_HEADER = 'x-inkglow-test-failure';

/**
 * A failure can only be injected when the server itself was explicitly started
 * for the E2E suite. A client-supplied header alone can never enable it.
 */
export function shouldInjectTestFailure(
  allowTestFailure: string | undefined,
  headerValue: string | null,
): boolean {
  return allowTestFailure === '1' && headerValue === '1';
}
