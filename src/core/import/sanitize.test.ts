import { describe, expect, it } from "vitest";
import { mapSheetRows } from "./mapping";
import { sanitizeId, sanitizeName, sanitizePlainText } from "./sanitize";
import { isHeicMime } from "@/core/photo/process";

describe("sanitizePlainText", () => {
  it("вырезает script и управляющие символы", () => {
    expect(sanitizePlainText('ok\u0000<script>alert(1)</script>tail')).toBe("oktail");
    expect(sanitizePlainText('x onclick="evil()" y')).toBe("x  y");
  });

  it("режет по лимиту", () => {
    expect(sanitizePlainText("abcdef", 3)).toBe("abc");
  });
});

describe("sanitizeName / sanitizeId", () => {
  it("чистит имя и id", () => {
    expect(sanitizeName("  Анна\u0007 ")).toBe("Анна");
    expect(sanitizeId("p1!<script>")).toBe("p1");
  });
});

describe("mapSheetRows + sanitize", () => {
  it("не пропускает script в notes на карту", () => {
    const rows = [
      ["id", "name", "notes"],
      ["a1", "Анна", '<script>alert(1)</script>заметка'],
    ];
    const result = mapSheetRows(rows);
    expect(result.people[0]?.person.notes).toBe("заметка");
  });
});

describe("isHeicMime", () => {
  it("ловим heic по mime и расширению", () => {
    expect(isHeicMime("image/heic")).toBe(true);
    expect(isHeicMime("", "shot.HEIF")).toBe(true);
    expect(isHeicMime("image/jpeg", "a.jpg")).toBe(false);
  });
});
