import { apiRequest } from '../../shared/api/http';

export function forgotPasswordApi(email: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ email }),
  });
}

export function resetPasswordApi(
  token: string,
  password: string
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ token, password }),
  });
}

export function verifyEmailApi(token: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>('/auth/verify-email', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ token }),
  });
}

export function resendVerificationApi(
  token: string
): Promise<{ alreadyVerified: boolean; message: string }> {
  return apiRequest<{ alreadyVerified: boolean; message: string }>(
    '/auth/resend-verification',
    {
      method: 'POST',
      token,
    }
  );
}
