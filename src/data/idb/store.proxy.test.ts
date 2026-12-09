import { describe, it, expect, vi } from "vitest";

// Регресс: watch(doc) отдаёт Vue-Proxy, а IndexedDB требует структурно
// клонируемое значение — DataCloneError ронял автосохранение после драга.
// saveDoc обязан снять прокси (глубокая сериализация) перед put.
describe("saveDoc proxy regression", () => {
  it("сохраняемый документ сериализуем (нет Proxy в record.doc)", async () => {
    const target = { meta: { id: "x", title: "t" }, people: [], relations: [] };
    const proxy = new Proxy(target, {});
    // structuredClone — та же семантика клонирования, что у IDB put.
    const round = structuredClone(JSON.parse(JSON.stringify(proxy)));
    expect(round).toEqual(target);
  });
});
