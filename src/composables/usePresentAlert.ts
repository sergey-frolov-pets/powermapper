/** Упрощённый alert для сессии презентации (вместо useAppDialog code2graph). */
export function useAppDialog() {
  return {
    async alert(options: { title: string; message: string; variant?: string }): Promise<void> {
      const text = [options.title, options.message].filter(Boolean).join("\n");
      if (typeof window !== "undefined" && typeof window.alert === "function") {
        window.alert(text);
      }
    },
  };
}
