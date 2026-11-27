const puppeteer = require("puppeteer-core");
const path = require("path");
const fs = require("fs");

async function main() {
  console.log("Starting frame rendering with Chrome headless...");
  const startTime = Date.now();

  const framesDir = path.join(__dirname, "frames");
  if (!fs.existsSync(framesDir)) {
    fs.mkdirSync(framesDir, { recursive: true });
  }

  const browser = await puppeteer.launch({
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: "new",
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage"
    ]
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });

  const htmlPath = "file://" + path.join(__dirname, "animation.html");
  await page.goto(htmlPath, { waitUntil: "networkidle0" });

  const totalFrames = 300; // 10 seconds @ 30 fps
  console.log(`Rendering ${totalFrames} frames...`);

  for (let i = 0; i < totalFrames; i++) {
    await page.evaluate((frameIdx) => {
      window.renderFrame(frameIdx);
    }, i);

    const frameFile = path.join(framesDir, `frame_${String(i).padStart(4, "0")}.png`);
    await page.screenshot({ path: frameFile, type: "png" });

    if (i % 50 === 0 || i === totalFrames - 1) {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`Frame ${i + 1}/${totalFrames} rendered (${elapsed}s elapsed)...`);
    }
  }

  await browser.close();
  const totalSec = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`All ${totalFrames} frames rendered in ${totalSec} seconds!`);
}

main().catch(err => {
  console.error("Render error:", err);
  process.exit(1);
});
