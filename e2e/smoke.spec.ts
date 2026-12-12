import { expect, test } from "@playwright/test";

test("новая карта → карточка → свойства", async ({ page }) => {
  await page.goto("/");
  const create = page.getByTestId("new-map").last();
  await expect(create).toBeVisible();
  await create.click();

  const canvas = page.getByTestId("power-canvas");
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  // Панель действий — по правой кнопке (на таче — долгий тап), не по левому клику.
  await canvas.click({ button: "right", position: { x: 280, y: 220 } });

  const spotPanel = page.locator(".action-panel");
  await expect(spotPanel).toBeVisible();
  await spotPanel.getByRole("button", { name: "Новая карточка" }).click();

  const card = page.locator('[data-testid="person-card"]').first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  await card.click({ button: "right", force: true });

  await expect(card).toHaveClass(/selected/);
  await expect(page.locator(".action-panel")).toBeVisible();
  await page.locator(".action-panel").getByRole("button", { name: "Свойства" }).click();
  await expect(page.locator(".inspector")).toBeVisible();
  await expect(page.locator(".inspector h2")).toContainText("Карточка");
});
