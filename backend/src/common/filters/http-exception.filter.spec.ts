import { ArgumentsHost, BadRequestException, NotFoundException } from '@nestjs/common';
import { GlobalHttpExceptionFilter } from './http-exception.filter';

describe('GlobalHttpExceptionFilter', () => {
  const jsonMock = jest.fn();
  const statusMock = jest.fn(() => ({ json: jsonMock }));
  const mockHost = {
    switchToHttp: () => ({
      getResponse: () => ({ status: statusMock }),
      getRequest: () => ({ requestId: 'req_test_123', method: 'GET', url: '/api/v1/test' }),
    }),
  } as unknown as ArgumentsHost;

  let filter: GlobalHttpExceptionFilter;

  beforeEach(() => {
    jest.clearAllMocks();
    filter = new GlobalHttpExceptionFilter();
  });

  it('formats 404 NotFoundException into unified error envelope', () => {
    filter.catch(new NotFoundException('Job not found'), mockHost);

    expect(statusMock).toHaveBeenCalledWith(404);
    expect(jsonMock).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Job not found',
        details: [],
      },
      requestId: 'req_test_123',
    });
  });

  it('formats class-validator array errors into VALIDATION_ERROR', () => {
    filter.catch(new BadRequestException(['email must be an email']), mockHost);

    expect(statusMock).toHaveBeenCalledWith(400);
    expect(jsonMock).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dữ liệu đầu vào không hợp lệ.',
        details: ['email must be an email'],
      },
      requestId: 'req_test_123',
    });
  });

  it('hides internal details on unexpected 500 errors', () => {
    const loggerSpy = jest.spyOn(filter['logger'], 'error').mockImplementation(() => undefined);
    filter.catch(new Error('DB secret boom'), mockHost);

    expect(statusMock).toHaveBeenCalledWith(500);
    expect(jsonMock).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
        details: [],
      },
      requestId: 'req_test_123',
    });
    loggerSpy.mockRestore();
  });

  it('generates fallback requestId and sets X-Request-Id header when missing', () => {
    const setHeader = jest.fn();
    const localJson = jest.fn();
    const localStatus = jest.fn(() => ({ json: localJson }));
    const hostWithoutId = {
      switchToHttp: () => ({
        getResponse: () => ({ status: localStatus, setHeader }),
        getRequest: () => ({ headers: {}, method: 'GET', url: '/missing' }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(new NotFoundException('Missing route'), hostWithoutId);

    expect(setHeader).toHaveBeenCalledWith('X-Request-Id', expect.stringMatching(/^req_/));
    expect(localJson).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        requestId: expect.stringMatching(/^req_/),
      }),
    );
  });
});
