import { expect, test } from '@playwright/test';

test('abre a tela inicial', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('ion-content')).toContainText('Missões em alta');
});
