import { JsonLoggerService } from './json-logger.service';

describe('JsonLoggerService', () => {
  it('writes structured JSON lines to stdout and stderr', () => {
    const stdoutSpy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const stderrSpy = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);

    const logger = new JsonLoggerService('TestContext');
    logger.log('hello');
    logger.warn('careful');
    logger.error('boom', 'stacktrace');

    expect(stdoutSpy).toHaveBeenCalledTimes(2);
    expect(stderrSpy).toHaveBeenCalledTimes(1);

    const infoEntry = JSON.parse(String(stdoutSpy.mock.calls[0][0]));
    expect(infoEntry).toMatchObject({
      level: 'info',
      service: 'job-matching-backend',
      context: 'TestContext',
      message: 'hello',
    });

    const errEntry = JSON.parse(String(stderrSpy.mock.calls[0][0]));
    expect(errEntry).toMatchObject({
      level: 'error',
      message: 'boom',
      stack: 'stacktrace',
    });

    stdoutSpy.mockRestore();
    stderrSpy.mockRestore();
  });
});

