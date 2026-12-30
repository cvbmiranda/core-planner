import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const TEST_EMAIL = `e2e-${randomUUID()}@coreplanner.test`;
const TEST_PASSWORD = 'e2e-password-123';

async function skipOnboardingIfShown(page: Page) {
  await expect(page.getByRole('button', { name: 'Pular agora' })).toBeVisible();
  await page.getByRole('button', { name: 'Pular agora' }).click();
  await expect(page.getByRole('heading', { name: /Início|Visão Geral/i })).toBeVisible();
}

async function loginAndSkipOnboarding(page: Page, email: string, password: string) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Entrar na sua conta' })).toBeVisible();
  await page.getByPlaceholder('voce@exemplo.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(password);

  const [loginRes, prefsRes] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().endsWith('/auth/login') && res.request().method() === 'POST'
    ),
    page.waitForResponse(
      (res) => res.url().endsWith('/me/preferences') && res.request().method() === 'GET'
    ),
    page.getByRole('button', { name: 'Entrar' }).click(),
  ]);

  expect(loginRes.status(), await loginRes.text()).toBe(200);
  expect(prefsRes.status(), await prefsRes.text()).toBe(200);
  await skipOnboardingIfShown(page);
}

test.describe.serial('Core Planner E2E critical flows', () => {
  test('1. registers account, skips onboarding, logs out and logs back in', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Não tem conta\? Criar cadastro/i }).click();
    await page.getByPlaceholder('Seu nome').fill('E2E User');
    await page.getByPlaceholder('voce@exemplo.com').fill(TEST_EMAIL);
    await page.getByPlaceholder('••••••••').fill(TEST_PASSWORD);

    const [registerRes, prefsRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/auth/register') && res.request().method() === 'POST'
      ),
      page.waitForResponse(
        (res) => res.url().endsWith('/me/preferences') && res.request().method() === 'GET'
      ),
      page.getByRole('button', { name: 'Cadastrar' }).click(),
    ]);

    expect(registerRes.status(), await registerRes.text()).toBe(201);
    expect(prefsRes.status(), await prefsRes.text()).toBe(200);
    await skipOnboardingIfShown(page);

    // Ensure no auth token is ever stored in localStorage or sessionStorage
    const storageDump = await page.evaluate(() => ({
      local: Object.entries(localStorage),
      session: Object.entries(sessionStorage),
    }));
    expect(JSON.stringify(storageDump)).not.toContain('eyJ');

    // Navigate to Conta and sign out
    await page.getByRole('button', { name: 'Conta' }).first().click();
    await expect(page.getByRole('heading', { name: 'Conta' })).toBeVisible();
    await page.getByRole('button', { name: 'Sair deste dispositivo' }).click();

    await expect(
      page.getByRole('heading', { name: 'Entrar na sua conta' })
    ).toBeVisible();

    // Log back in
    await loginAndSkipOnboarding(page, TEST_EMAIL, TEST_PASSWORD);
  });

  test('2. creates a habit, toggles daily checklist and persists across reload', async ({
    page,
  }) => {
    await loginAndSkipOnboarding(page, TEST_EMAIL, TEST_PASSWORD);

    await page.getByRole('button', { name: 'Hábitos' }).first().click();
    await expect(page.getByRole('heading', { name: 'Hábitos' })).toBeVisible();

    await page
      .getByRole('button', { name: /Novo hábito/i })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();

    await page.getByPlaceholder('Ex.: Ler 20 minutos').fill('Beber 2L de água');
    await page.getByRole('button', { name: /Criar hábito|Salvar/i }).click();

    await expect(page.getByText('Beber 2L de água').first()).toBeVisible();

    // Toggle the habit checkbox in today's checklist
    const toggleBtn = page
      .getByRole('checkbox', { name: /Beber 2L de água/i })
      .or(page.getByRole('button', { name: /Beber 2L de água/i }))
      .first();
    await toggleBtn.click();

    // Reload page -> silent refresh restores session and habit remains persisted
    await page.reload();
    await skipOnboardingIfShown(page);
    await page.getByRole('button', { name: 'Hábitos' }).first().click();
    await expect(page.getByText('Beber 2L de água').first()).toBeVisible();
  });

  test('3. uses Today water action, logs a quick finance transaction and signs out cleanly', async ({
    page,
  }) => {
    await loginAndSkipOnboarding(page, TEST_EMAIL, TEST_PASSWORD);

    // Unified "Hoje" hub is visible with direct +250 ml hydration action
    await expect(page.getByRole('heading', { name: 'Hoje' })).toBeVisible();
    await page.getByRole('button', { name: '+250 ml' }).click();
    await expect(page.getByText(/Água hoje: 250 ml/i)).toBeVisible();

    await page.getByRole('button', { name: 'Finanças' }).first().click();
    await expect(page.getByRole('heading', { name: 'Finanças' })).toBeVisible();

    // Use deterministic quick phrase input
    const quickInput = page.getByLabel('Lançamento rápido por frase');
    await quickInput.fill('Mercado 85,50');
    await page.getByRole('button', { name: 'Lançar' }).click();

    await expect(page.getByText('Mercado').first()).toBeVisible();
    await expect(page.getByText(/85,50/).first()).toBeVisible();

    // Sign out
    await page.getByRole('button', { name: 'Conta' }).first().click();
    await page.getByRole('button', { name: 'Sair deste dispositivo' }).click();
    await expect(
      page.getByRole('heading', { name: 'Entrar na sua conta' })
    ).toBeVisible();
  });
});
