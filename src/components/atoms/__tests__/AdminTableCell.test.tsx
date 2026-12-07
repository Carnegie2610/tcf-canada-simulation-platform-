import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminTableCell } from "@/components/atoms/AdminTableCell";

describe("AdminTableCell", () => {
  it("renders only its children — no stray text", () => {
    const html = renderToStaticMarkup(
      <table>
        <tbody>
          <tr>
            <AdminTableCell>Awa</AdminTableCell>
          </tr>
        </tbody>
      </table>
    );
    expect(html).toMatch(/<td[^>]*>Awa<\/td>/);
    expect(html).not.toContain("//");
  });
});
