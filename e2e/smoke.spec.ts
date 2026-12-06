import { expect, test } from "@playwright/test";

test("открыть пример → выделить карточку → свойства", async ({ page }) => {
  await page.goto("/");
  const open = page.getByTestId("open-sample").last();
  await expect(open).toBeVisible();
  await open.click();

  const card = page.locator('[data-testid="person-card"]').first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  await card.click({ force: true });

  await expect(card).toHaveClass(/selected/);
  await expect(page.locator(".action-panel")).toBeVisible();
  await page.locator(".action-panel").getByRole("button", { name: "Свойства" }).click();
  await expect(page.locator(".inspector")).toBeVisible();
  await expect(page.locator(".inspector h2")).toContainText("Карточка");
});
