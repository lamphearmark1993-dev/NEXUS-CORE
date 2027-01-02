import asyncio, sys
from playwright.async_api import async_playwright
OUT="/workspace/projects/8f77d7eb-e2c1-486e-90aa-b83a2f11059e/work/rollforge/shots"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg = await b.new_page(viewport={"width":390,"height":844}, device_scale_factor=2)
        errs=[]
        pg.on("console", lambda m: errs.append(m.type+": "+m.text) if m.type=="error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror: "+str(e)))
        await pg.goto("http://localhost:8765/index.html")
        await pg.evaluate("localStorage.clear()"); await pg.reload()
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f"{OUT}/D20.png")
        for t in ["D2","D3","D4","D6","D8","D10","D%","D12"]:
            await pg.click(f"#dies button[data-t='{t}']"); await pg.wait_for_timeout(700)
            await pg.screenshot(path=f"{OUT}/{t.replace('%','pct')}.png")
        await pg.click("#dies button[data-t='D6']"); await pg.select_option("#faceStyle","1"); await pg.select_option("#material","6"); await pg.wait_for_timeout(700)
        await pg.screenshot(path=f"{OUT}/D6_pips_brass.png")
        async with pg.expect_download() as dl: await pg.click("#xSet")
        d = await dl.value; await d.save_as(f"{OUT}/set.zip"); print("download", d.suggested_filename)
        print("ERRORS:", errs)
        await b.close()
asyncio.run(main())
