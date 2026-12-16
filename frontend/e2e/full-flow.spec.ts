import { expect, test } from '@playwright/test';

test.describe('Job-Matching v2 Full-Stack E2E', () => {
  test('Candidate registers, browses jobs, uploads CV, receives AI matches, and applies', async ({
    page,
  }) => {
    const email = `e2e.${Date.now()}@student.local`;

    await page.goto('/');
    await page.getByRole('button', { name: /^Đăng ký$/i }).click();
    await page.getByLabel('Họ và tên').fill('Sinh Viên E2E');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu').fill('Password123!');
    await page.getByRole('button', { name: /Tạo tài khoản/i }).click();

    await expect(page.getByText('Cổng Ứng viên')).toBeVisible();
    await expect(page.getByText(/Backend Engineer/i)).toBeVisible();

    // Switch to CV & AI tab and upload a valid PDF resume
    await page.getByRole('button', { name: /CV & Gợi ý AI/i }).click();
    const pdfPayload = Buffer.from(
      '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\nTypeScript NestJS PostgreSQL Docker 2 years experience',
    );
    await page.locator('input[type="file"]').setInputFiles({
      name: 'e2e_resume.pdf',
      mimeType: 'application/pdf',
      buffer: pdfPayload,
    });

    await expect(page.getByText('e2e_resume.pdf', { exact: true })).toBeVisible();
    await expect(page.getByText('COMPLETED')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/Việc làm AI gợi ý/i)).toBeVisible();

    // Apply directly from AI Match card and check Job Tracker
    await page.getByRole('button', { name: /Ứng tuyển bằng CV này/i }).first().click();
    await expect(page.getByText(/Đã nộp đơn ứng tuyển thành công/i)).toBeVisible();
    await page.getByRole('button', { name: /Theo dõi ứng tuyển/i }).click();
    await expect(page.getByText('APPLIED')).toBeVisible();
  });

  test('Admin logs in and runs idempotent AI Crawler sync twice', async ({ page }) => {
    await page.goto('/');
    await page.getByText(/Quản trị viên \(Admin\)/i).click();
    await page.getByRole('button', { name: /Đăng nhập/i }).last().click();

    await expect(page.getByText('Cổng Quản trị viên')).toBeVisible();
    const runBtn = page.getByRole('button', { name: /Chạy Crawler đồng bộ JD ngay/i });
    await runBtn.click();
    await expect(page.getByText(/Nguồn vn-jobboard: cào 3 JD/i)).toBeVisible();

    // Second run must update 3, create 0 (idempotent!)
    await runBtn.click();
    await expect(page.getByText(/tạo mới 0, cập nhật chống trùng 3/i)).toBeVisible();
  });
});
