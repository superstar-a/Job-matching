import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { authApi } from '../../api/endpoints';
import AuthView from './AuthView';

describe('AuthView', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fills demo credentials and submits login successfully', async () => {
    const onAuth = vi.fn();
    vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'tok',
      user: { id: 'u1', email: 'candidate@student.local', fullName: 'Nam', role: 'CANDIDATE' },
    });

    render(<AuthView onAuthenticated={onAuth} />);

    fireEvent.click(screen.getByText(/Ứng viên \(Demo\)/i));
    const submitBtn = screen.getAllByRole('button', { name: /Đăng nhập/i }).pop()!;
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(onAuth).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'candidate@student.local', role: 'CANDIDATE' }),
      );
    });
  });

  it('switches to register mode and displays server error on failure', async () => {
    vi.spyOn(authApi, 'register').mockRejectedValue(new Error('Email này đã được đăng ký.'));

    render(<AuthView onAuthenticated={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /^Đăng ký$/i }));
    fireEvent.change(screen.getByLabelText(/Họ và tên/i), { target: { value: 'Test User' } });
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'dup@test.local' } });
    fireEvent.change(screen.getByLabelText(/Mật khẩu/i), { target: { value: 'Password123!' } });
    fireEvent.click(screen.getByRole('button', { name: /^Nhà tuyển dụng$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tạo tài khoản/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Email này đã được đăng ký.');
    });
  });
});
