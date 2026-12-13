/** Error response of the mock backend, with the message the real one would send. */
export class MockError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
