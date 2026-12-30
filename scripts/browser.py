"""Optional production smoke test. Run after npm run build from the repo root."""
import argparse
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
    page.select_option("#finish", "brick")
    assert "Unpriced" in page.inner_text("#impact")
    click("#paint")
    assert "Incomplete estimate" in page.inner_text("#total")
    click("#cost")
    assert "Quote needed" in page.inner_text("#result")
    for rate in ("0", "350"):
        page.fill("[name=brickRate]", rate)
        page.press("[name=brickRate]", "Tab")
        assert "Quote needed" not in page.inner_text("#result")
        if rate == "0":
            included = amounts(page.inner_text("#result"))[0]
            assert "Included" in page.inner_text("#result")
    quoted = amounts(page.inner_text("#result"))[0]
    assert quoted > included
    click("#design")
    page.select_option("#finish", "plain")
    assert amounts(page.inner_text("#impact"))[-1] == included
    click("#save")
    page.reload()
    click('[data-saved="0"]')
    assert amounts(page.inner_text("#total"))[0] == quoted
    print("Verified brick differential", quoted-included)
    page.route("**/vectors.json", lambda route: route.abort())
    page.reload()
    click("#read")
    click("#run")
    page.wait_for_selector("[data-choice]")
    assert "Offline preference rules" in page.inner_text("section")
    # Simulate a pre-clearance snapshot in this disposable browser profile.
    page.locator(".comparisons article").filter(has_text="Front lounge").locator("[data-choice]").click()
    click("#summary")
    with page.expect_download() as legacy_download:
        click("#export")
    legacy = json.loads(legacy_download.value.path().read_bytes())
    floor = legacy["floors"][0]
    door = next(o for o in floor["openings"] if o["wallId"] == "wall-living-0")
    sofa = next(o for o in floor["furniture"] if o["id"] == "sofa")
    sofa["x"] = next(r for r in floor["rooms"] if r["id"] == "living")["polygon"][0][0] + door["offset"]
    page.evaluate("""x => localStorage.setItem('angan.library.v1', JSON.stringify([x]))""", legacy)
    page.reload()
    page.once("dialog", lambda d: d.dismiss())
    click('[data-saved="0"]')
    assert page.locator("#brief").is_visible()
    page.once("dialog", lambda d: d.accept())
    click('[data-saved="0"]')
    assert "recovered" in page.input_value("#name")
    click("#save")
    copy, original = page.evaluate("JSON.parse(localStorage.getItem('angan.library.v1'))")
    assert original == legacy
    assert copy["metadata"]["localId"] != original["metadata"]["localId"]
    assert copy["cost"]["total"] == original["cost"]["total"]
    assert copy["floors"][0]["furniture"] != original["floors"][0]["furniture"]
    assert not errors, errors
    print("Browser checks passed", saving, "INR saved,", cost["total"], "INR,", len(pdf), "PDF bytes")


def benchmark(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(30000)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    page.click("#read")
    page.fill("[name=budget]", "4000000")
    page.click("#run")
    page.click('[data-choice="0"]')
    report = {"browser": page.context.browser.version, "viewport": page.viewport_size,
              "sceneMs": [], "heapBytesAfterClose": []}
    for cycle in range(20):
        page.evaluate("""() => document.querySelector('#orbit').addEventListener(
          'click', () => window.sceneStart = performance.now(), {capture:true,once:true})""")
        page.click("#orbit")
        page.wait_for_selector("canvas")
        report["sceneMs"].append(page.evaluate("""() => new Promise(resolve =>
          requestAnimationFrame(() => requestAnimationFrame(() =>
            resolve(Math.round(performance.now() - window.sceneStart)))))"""))
        if cycle == 0:
            report.update(page.evaluate("""() => {
              const c=document.querySelector('canvas'), gl=c.getContext('webgl2')
              if(!gl || gl.isContextLost()) throw Error('No active WebGL2 context')
              const ext=gl.getExtension('WEBGL_debug_renderer_info')
              return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unavailable',
                buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]}
            }"""))
            page.click("#walk")
            page.keyboard.down("w")
            try:
                report["walk"] = page.evaluate("""() => new Promise((resolve,reject)=>{
                  let last=performance.now(),start=last
                  const gaps=[], timeout=setTimeout(()=>reject(Error('Frame timeout')),30000)
                  function sample(now){
                    if(document.hidden) return reject(Error('Keep benchmark tab visible'))
                    if(now>last){gaps.push(now-last); last=now}
                    if(now-start<5000) return requestAnimationFrame(sample)
                    clearTimeout(timeout)
                    gaps.sort((a,b)=>a-b)
                    const q=p=>+gaps[Math.ceil(gaps.length*p)-1].toFixed(2)
                    resolve({frames:gaps.length,medianMs:q(.5),p95Ms:q(.95),
                      callbacksPerSecond:+(1000*gaps.length/(now-start)).toFixed(1)})
                  }
                  requestAnimationFrame(sample)
                })""")
            finally:
                page.keyboard.up("w")
            page.keyboard.press("Escape")
        page.click("#compare")
        page.wait_for_selector("canvas", state="detached")
        report["heapBytesAfterClose"].append(page.evaluate("performance.memory?.usedJSHeapSize ?? null"))
        if cycle < 19:
            page.click('[data-choice="0"]')
    report["errors"] = errors
    print(json.dumps(report, indent=2))
    if errors:
        raise RuntimeError("Browser errors during benchmark")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--benchmark", action="store_true", help="Run visible Chrome using default graphics settings")
    args = parser.parse_args()
    if not Path("dist/index.html").exists():
        raise SystemExit("Run npm run build first")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Static, directory="dist")) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            path = os.getenv("ANGAN_CHROMIUM")
            if args.benchmark:
                browser = pw.chromium.launch(headless=False, executable_path=path,
                                             channel=None if path else "chrome")
            else:
                browser = pw.chromium.launch(executable_path=path,
                    args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            try:
                if args.benchmark:
                    benchmark(browser.new_page(viewport={"width": 1920, "height": 1080}))
                else:
                    exercise(browser.new_page())
            finally:
                browser.close()
                server.shutdown()
