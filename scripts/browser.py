"""Optional production smoke test. Run after npm run build from the repo root."""
import json
import os
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(12000)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    click = page.click
    click("#read")
    page.fill("[name=budget]", "10000")
    click("#run")
    page.wait_for_function("document.querySelector('#msg').textContent.includes('No compatible')")
    assert "No compatible" in page.inner_text("#msg")
    page.fill("[name=budget]", "4000000")
    click("#run")
    page.wait_for_selector("[data-choice]")
    assert "Pretrained GloVe" in page.inner_text("section")
    cards = page.locator(".comparisons article").all_inner_texts()
    print("Compared", len(cards), "designs")
    assert len(cards) == 6
    selected = max(range(len(cards)), key=lambda i: int(re.search(r"₹([0-9,]+)", cards[i])[1].replace(",", "")))
    click(f'[data-choice="{selected}"]')
    before = page.inner_text("#total")
    page.select_option("#wall", page.locator('#wall option[value$=":outside"]').first.get_attribute("value"))
    page.select_option("#finish", "bands")
    click("#paint")
    after = page.inner_text("#total")
    assert after != before
    click("#undo")
    assert before == page.inner_text("#total")
    click("#redo")
    click("#orbit")
    page.wait_for_selector("canvas")
    click("#roof")
    click("#walk")
    page.keyboard.press("w")
    page.keyboard.press("Escape")
    page.select_option("#rooms", index=1)
    click("#cost")
    page.check("#add0")
    page.fill("[name=unit0]", "2500")
    page.press("[name=unit0]", "Tab")
    assert "2,500" in page.inner_text("#result")
    switch = page.locator("article").filter(has_text="Smart switches")
    switch.locator("input[type=checkbox]").check()
    switch.locator("input[type=number]").fill("1200")
    switch.locator("input[type=number]").press("Tab")
    page.get_by_role("button", name="Defer Smart switches", exact=False).click()
    assert not switch.locator("input[type=checkbox]").is_checked()
    assert page.locator("[data-switch]").count() > 0
    click("#save")
    amounts = lambda text: [int(n.replace(",", "")) for n in re.findall(r"₹([0-9,]+)", text)]
    original = amounts(page.inner_text("#result"))[0]
    alternative, saving = amounts(page.locator("#result p:has(+ button[data-switch])").first.inner_text())[:2]
    assert original - alternative == saving > 0
    page.once("dialog", lambda dialog: dialog.accept())
    click('[data-switch="0"]')
    assert "revised" in page.input_value("#name")
    assert amounts(page.inner_text("#total"))[0] == alternative
    click("#compare")
    click(f'[data-choice="{selected}"]')
    assert amounts(page.inner_text("#total"))[0] == original == amounts(after)[0] + 2500
    click("#orbit")
    page.wait_for_selector("canvas")
    click("#summary")
    page.wait_for_function("document.querySelector('img')?.naturalWidth > 0")
    pdf = page.pdf(format="A4", print_background=True)
    assert pdf.startswith(b"%PDF-")
    with page.expect_download() as download:
        click("#export")
    raw = download.value.path().read_bytes()
    saved = json.loads(raw)
    cost = saved["cost"]
    assert cost["total"] == cost["base"] + cost["finish"] + 2500
    assert any(w.get("outsideFinish") == "bands" for w in saved["floors"][0]["walls"])
    page.reload()
    click('[data-saved="0"]')
    restored = page.inner_text("#total")
    click("#home")
    for data in (b'{"schemaVersion":2}', raw):
        page.set_input_files("#file", dict(name="test.json", mimeType="application/json", buffer=data))
        if data != raw:
            page.wait_for_function("document.querySelector('#msg').textContent.includes('Invalid')")
    page.wait_for_selector("#total")
    assert restored == page.inner_text("#total")
    click("#save")
    click("#home")
    assert page.locator("[data-saved]").count() == 2
    click('[data-saved="0"]')
    page.set_viewport_size(dict(width=390, height=844))
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    page.route("**/vectors.json", lambda route: route.abort())
    page.reload()
    click("#read")
    click("#run")
    page.wait_for_selector("[data-choice]")
    assert "Offline preference rules" in page.inner_text("section")
    assert not errors, errors
    print("Browser checks passed", saving, "INR saved,", cost["total"], "INR,", len(pdf), "PDF bytes")


if __name__ == "__main__":
    if not Path("dist/index.html").exists():
        raise SystemExit("Run npm run build first")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Static, directory="dist")) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv("ANGAN_CHROMIUM"),
                                         args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            try:
                exercise(browser.new_page())
            finally:
                browser.close()
                server.shutdown()
