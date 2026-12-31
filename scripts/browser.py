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
    assert page.input_value("[name=location]") == "Hyderabad"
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
    for _ in range(2):
        page.select_option("#rooms", "bed1")
        page.wait_for_function("document.querySelector('#hint').textContent.includes('Last visit · Bedroom 1')")
        assert page.input_value("#rooms") == ""
        assert page.evaluate("document.activeElement.tagName") == "CANVAS"
        page.keyboard.press("Escape")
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
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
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
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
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
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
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
    page.select_option("#browse",label="Front lounge")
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
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
    copy, original = page.evaluate("JSON.parse(localStorage.getItem('angan.library.v1'))")
    assert original == legacy
    assert copy["metadata"]["localId"] != original["metadata"]["localId"]
    assert copy["cost"]["total"] == original["cost"]["total"]
    assert copy["floors"][0]["furniture"] != original["floors"][0]["furniture"]
    assert not errors, errors
    print("Browser checks passed", saving, "INR saved,", cost["total"], "INR,", len(pdf), "PDF bytes")


def partitions(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(15000)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    click = page.click
    click("#read")
    click("#run")
    click('[data-choice="0"]')

    def snapshot():
        return page.inner_html("#stage svg"), page.text_content("#schedule"), page.inner_text("#total")

    before = snapshot()
    click("#resize")
    assert page.evaluate("document.activeElement.closest('dialog') !== null")
    page.fill("#shift", "9999")
    assert page.is_disabled("#applyShift") and page.inner_text("#resultShift")
    assert snapshot() == before and page.is_disabled("#undo")
    page.keyboard.press("Escape")
    page.wait_for_selector("dialog", state="detached")
    assert page.evaluate("document.activeElement.id") == "resize"

    click("#resize")
    for index in range(page.locator("#partition option").count()):
        page.select_option("#partition", index=index)
        click("#plus")
        if page.is_enabled("#applyShift"):
            break
    assert page.is_enabled("#applyShift") and "→" in page.inner_text("#resultShift")
    assert snapshot() == before
    click("#applyShift")
    page.wait_for_selector("dialog", state="detached")
    after = snapshot()
    assert before[0] != after[0] and before[1] != after[1]
    click("#undo")
    assert snapshot() == before and page.is_disabled("#undo")
    click("#redo")
    assert snapshot() == after
    click("#save")
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
    page.reload()
    click('[data-saved="0"]')
    assert snapshot() == after
    outside = page.locator("#wall option").filter(has_text="· outside").first
    page.select_option("#wall", outside.get_attribute("value"))
    click("#focusWall")
    page.wait_for_selector("#stage canvas")
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Inspecting')")
    page.keyboard.press("Escape")
    click("#plan")
    assert snapshot() == after
    assert not errors, errors
    print("Partition rejection, preview, apply, undo, redo, restore and wall focus passed")


def continuity(page):
    page.set_default_timeout(10000)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    brief = page.input_value("#brief") + " Gabled roof."
    page.fill("#brief", brief)
    page.click("#read")
    page.click("#run")
    page.wait_for_selector("[data-choice]")
    mismatches = page.locator(".comparisons article").filter(has_text="(requested gable)")
    assert mismatches.count() and "No unmatched" not in mismatches.first.inner_text()
    page.click('[data-choice="1"]')
    page.click("#cost")
    page.fill("[name=rate]", "21000")
    page.press("[name=rate]", "Tab")
    page.click("#save")
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
    other = page.context.new_page()
    other.goto(page.url)
    other.click('[data-saved="0"]')
    page.click("#design")
    for tab, name in [(page, "Newer"), (other, "Parallel")]:
        tab.fill("#name", name)
        tab.press("#name", "Tab")
        tab.click("#save")
        tab.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
    assert "separate copy" in other.inner_text("#msg")
    other.click("#home")
    assert other.locator("[data-saved]").count() == 2
    assert "Newer" in other.inner_text('[data-saved="1"]')
    other.close()
    page.click("#home")
    page.fill("#brief", "unrelated brief")
    page.click("#compare")
    page.click("#back")
    assert page.input_value("[name=rate]") == "21000"
    assert brief in page.inner_text("section")
    print("Preference mismatches, edited rate, original brief and two-tab save passed")


def assembly_and_furniture(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(20000)
    page.emulate_media(reduced_motion="reduce")
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    click = page.click
    click("#read")
    click("#run")
    click('[data-choice="0"]')
    total = page.inner_text("#total")
    items = page.locator("#item option")
    count = items.count()
    click("#furnish summary")
    page.select_option("#targetRoom", "living")
    page.select_option("#kind", "sofa")
    click("#addItem")
    added = page.input_value("#item")
    assert added.startswith("sofa-") and items.count() == count + 1, page.inner_text("#msg")
    assert page.inner_text("#total") == total
    click("#save")
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
    page.reload()
    click('[data-saved="0"]')
    page.select_option("#item", added)
    assert items.count() == count + 1 and page.inner_text("#total") == total

    click("#assemble")
    page.wait_for_selector("[data-play]")
    assert page.is_disabled("[data-prev]") and page.input_value("[data-step]") == "0"
    click("[data-next]")
    assert page.input_value("[data-progress]") == "1"
    page.select_option("[data-step]", "4")
    assert page.get_attribute("[data-progress]", "aria-valuetext") == "Furniture · 67%"
    page.select_option("[data-speed]", "2")
    assert page.input_value("[data-speed]") == "2"
    click("[data-prev]")
    assert page.input_value("[data-step]") == "3"
    click("[data-finish]")
    assert page.is_disabled("[data-next]") and page.inner_text("[data-play]") == "Replay"
    click("[data-play]")
    page.wait_for_function("document.querySelector('[data-progress]').valueAsNumber > 0 && document.querySelector('[data-play]').textContent === 'Pause'")
    click("#orbit")
    page.wait_for_selector("[data-play]", state="detached")
    assert page.locator("#stage canvas").count() == 1
    click("#assemble")
    assert page.input_value("[data-step]") == "0"
    click("#plan")
    page.wait_for_selector("#stage svg")
    assert not page.locator("#stage canvas, [data-progress]").count()

    page.select_option("#item", added)
    click("#removeItem")
    assert items.count() == count and page.inner_text("#total") == total
    click("#undo")
    page.select_option("#item", added)
    assert items.count() == count + 1
    click("#redo")
    click("#save")
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
    page.reload()
    click('[data-saved="0"]')
    assert items.count() == count and page.inner_text("#total") == total
    assert not errors, errors
    click("#cost")
    page.check("#priceFurniture")
    assert "Quote needed" in page.inner_text("#result")
    for type_, rate in (("bed", "0"), ("counter", "0"), ("sofa", "3100")):
        field = f'[name="piece-{type_}"]'
        page.fill(field, rate)
        page.press(field, "Tab")
    assert "Quote needed" not in page.inner_text("#result")
    click("#design")
    def priced():
        return int(re.search(r"₹([0-9,]+)", page.inner_text("#total"))[1].replace(",", ""))
    base = priced()
    click("#furnish summary")
    page.select_option("#targetRoom", "living")
    page.select_option("#kind", "sofa")
    click("#addItem")
    assert priced() == base + 3100
    click("#undo")
    assert priced() == base
    click("#redo")
    click("#save")
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
    page.reload()
    click('[data-saved="0"]')
    assert priced() == base + 3100
    click("#assemble")
    page.wait_for_selector("[data-play]")
    click("#summary")
    page.wait_for_function("document.querySelector('.report img')?.naturalWidth > 0")
    assert "Sofa ×" in page.inner_text(".report")
    assert not errors, errors
    print("Furniture quotes, undo, restore and assembly summary passed")
    print("Assembly stepping, replay, interruption, exit and furniture persistence passed")


def phase_two(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    url = f"http://127.0.0.1:{server.server_port}/"
    def review(text):
        page.goto(url)
        page.fill("#brief", text)
        page.click("#read")
        page.click("#run")
    review("2BHK or 3BHK 40x60 ft, 55 lakh")
    assert page.locator("#confirmBrief:invalid").count() == 1
    page.select_option("[name=facing]", "west")
    page.fill("[name=bhk]", "3")
    page.check("#confirmBrief")
    page.click("#run")
    page.wait_for_selector("[data-choice]")
    for width in (390, 1600):
        page.set_viewport_size({"width": width, "height": 900})
        page.fill("#max", "")
        page.locator("#max").press_sequentially("4000000", delay=30)
        assert page.input_value("#max") == "4000000"
        page.press("#max", "Enter")
        assert page.input_value("#max") == "4000000"
        page.fill("#max", "1")
        page.click("#filterPrice button")
        assert not page.locator("[data-choice]").count()
        page.fill("#max", "")
        page.click("#filterPrice button")
        page.wait_for_selector("[data-choice]")
    print("Mobile and desktop budget input, no matches and reset passed")
    for prompt in ["4BHK 8x8 ft 60 lakh", "2BHK apartment with garden 40x60 ft 55 lakh"]:
        review(prompt)
        page.wait_for_function("document.querySelector('#msg').textContent.length > 0")
        assert not page.locator("[data-choice]").count()
    for index, prompt in enumerate(["2BHK apartment 40x60 ft 65 lakh", "3BHK villa 55x70 ft 95 lakh",
                                    "3BHK house 100x120 m 1 crore 20 lakh"]):
        review(prompt)
        page.wait_for_selector("[data-choice]")
        assert page.locator("[data-choice]").count() >= 3
        page.select_option("#sort", "price")
        page.locator("[data-expand]").first.click()
        assert page.locator("#enlarged svg").is_visible()
        page.click("#enlarged button")
        page.locator("[data-choice]").first.click()
        page.click("#save")
        page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
        page.click("#home")
        assert page.locator("[data-saved]").count() == index + 1
    page.click('[data-example="0"]')
    page.click("#read")
    page.click("#run")
    page.locator(".comparisons article").filter(has_text="Private foyer").locator("[data-choice]").click()
    page.click("#cost")
    page.click("#references summary")
    for value in ("24410", "20750"):
        page.click(f'[data-par="{value}"]')
        assert page.input_value("[name=rate]") == value
    page.fill("[name=rate]", "22500")
    page.press("[name=rate]", "Tab")
    assert page.input_value("[name=kind]") == "override"
    page.check("#priceRoof")
    assert "Quote needed" in page.inner_text("#result")
    page.fill("[name=roofRate]", "125")
    page.press("[name=roofRate]", "Tab")
    page.click("#summary")
    with page.expect_download() as data:
        page.click("#export")
    project = json.loads(data.value.path().read_bytes())
    cost = project["cost"]
    assert cost["roofUpgrade"] == round(125 * cost["quantities"]["roofArea"]) > 0
    assert cost["total"] == cost["base"] + cost["roofUpgrade"]
    assert not errors, errors
    print("Contradictions, impossible briefs, all property types, repeated saves, rate references and gable export passed")


def mobile_recovery(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(20000)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    tap = page.tap

    def fit():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), page.url

    fit()
    tap("#read")
    fit()
    tap("#run")
    page.wait_for_selector("[data-choice]")
    fit()
    tap('[data-choice="0"]')
    fit()
    total = page.inner_text("#total")
    tap("#save")
    page.wait_for_function("document.querySelector('#msg').textContent.includes('Saved')")
    original = page.evaluate("localStorage.getItem('angan.library.v1')")
    invalid = json.loads(original)[0]
    invalid["floors"][0]["openings"][0]["offset"] = -1
    tap("#home")
    for raw, message in [(b'{', 'valid project JSON'), (json.dumps(invalid).encode(), 'Invalid project')]:
        page.set_input_files("#file", dict(name="bad.json", mimeType="application/json", buffer=raw))
        page.wait_for_function("s => document.querySelector('#msg').textContent.includes(s)", arg=message)
        assert page.evaluate("localStorage.getItem('angan.library.v1')") == original
    page.reload()
    tap('[data-saved="0"]')
    assert page.inner_text("#total") == total

    heap = []
    for cycle in range(3):
        tap("#walk")
        page.wait_for_selector("#stage canvas")
        assert page.locator("canvas").count() == 1
        fit()
        canvas = page.locator("#stage canvas")
        canvas.evaluate("el => el.scrollIntoView({block:'center'})")
        box = canvas.bounding_box()
        session = page.context.new_cdp_session(page)
        # Drag on the right to look, then on the left to walk.
        for fraction, dx, dy in [(0.8, -65, 0), (0.15, 0, -45)]:
            before = canvas.screenshot()
            x, y = box["x"] + fraction * box["width"], box["y"] + box["height"]/2
            for event, points in [("touchStart", [{"x": x, "y": y}]),
                                  ("touchMove", [{"x": x + dx, "y": y + dy}])]:
                session.send("Input.dispatchTouchEvent", {"type": event, "touchPoints": points})
            page.wait_for_timeout(450)
            session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            assert canvas.screenshot() != before, (cycle, fraction)
        session.detach()
        page.keyboard.press("Escape")
        tap("#plan")
        page.wait_for_selector("#stage svg")
        assert page.locator("canvas").count() == 0
        assert page.inner_text("#total") == total
        heap.append(page.evaluate("performance.memory?.usedJSHeapSize ?? null"))
    tap("#cost")
    fit()
    tap("#summary")
    fit()
    assert not errors, errors
    print("Mobile save, malformed import isolation and 3 walk exits passed. JS heap bytes:", heap)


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
                    mobile_recovery(browser.new_page(viewport={"width": 390, "height": 844},
                                                     is_mobile=True, has_touch=True))
                    phase_two(browser.new_page())
                    exercise(browser.new_page())
                    partitions(browser.new_page())
                    assembly_and_furniture(browser.new_page())
                    continuity(browser.new_context().new_page())
            finally:
                browser.close()
                server.shutdown()
