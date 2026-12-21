const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const { spawn } = require("child_process");

const app = express();
const port = process.env.PORT || 8080;
const uploadRoot = "/tmp/pdf-fallback";
fs.mkdirSync(uploadRoot, { recursive: true });

const allowedOrigins = new Set([
  "https://www.digicybercafe.online",
  "https://digicybercafe.online",
  "http://localhost:3000",
]);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed"));
  },
}));

const upload = multer({
  dest: uploadRoot,
  limits: { fileSize: 60 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    callback(null, file.mimetype === "application/pdf");
  },
});

async function removeFile(filePath) {
  if (!filePath) return;
  await fsp.unlink(filePath).catch(() => undefined);
}

async function hasPdfMagic(filePath) {
  const handle = await fsp.open(filePath, "r");
  try {
    const buffer = Buffer.alloc(5);
    await handle.read(buffer, 0, buffer.length, 0);
    return buffer.subarray(0, 4).toString("ascii") === "%PDF";
  } finally {
    await handle.close();
  }
}

async function runGhostscript(inputPath, outputPath, targetKb) {
  const targetBytes = targetKb * 1024;
  const settings = [
    ["-dPDFSETTINGS=/ebook", "-r150"],
    ["-dPDFSETTINGS=/screen", "-r120"],
    ["-dPDFSETTINGS=/screen", "-r72"],
  ];
  let lastError;
  for (const [pdfSettings, resolution] of settings) {
    await removeFile(outputPath);
    try {
      await spawnGhostscript(inputPath, outputPath, pdfSettings, resolution);
      const stat = await fsp.stat(outputPath);
      if (stat.size <= targetBytes || resolution === "-r72") return;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
}

async function spawnGhostscript(inputPath, outputPath, pdfSettings, resolution) {
  await new Promise((resolve, reject) => {
    const gs = spawn("gs", [
      "-dBATCH", "-dNOPAUSE", "-dSAFER", pdfSettings,
      "-dDownsampleColorImages=true", "-dDownsampleGrayImages=true",
      "-dDownsampleMonoImages=true", "-dColorImageResolution=150",
      "-dGrayImageResolution=150", "-dMonoImageResolution=300",
      resolution, "-sDEVICE=pdfwrite", `-sOutputFile=${outputPath}`, inputPath,
    ], { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    gs.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    gs.on("error", reject);
    gs.on("exit", (code) => code === 0 ? resolve() : reject(new Error(stderr || `Ghostscript exited ${code}`)));
  });
}

app.post("/api/compress-fallback", upload.single("file"), async (req, res) => {
  const inputPath = req.file?.path;
  let outputPath;
  let responseCleanupStarted = false;
  const cleanupOutput = async () => {
    if (responseCleanupStarted) return;
    responseCleanupStarted = true;
    await removeFile(outputPath);
  };
  try {
    if (!req.file) return res.status(400).json({ error: "A PDF file is required." });
    if (!await hasPdfMagic(inputPath)) return res.status(400).json({ error: "The uploaded file is not a valid PDF." });
    const targetKb = Number(req.body.targetKb);
    if (!Number.isFinite(targetKb) || targetKb < 1) return res.status(400).json({ error: "targetKb must be at least 1." });

    outputPath = path.join(uploadRoot, `output-${process.pid}-${Date.now()}.pdf`);
    await runGhostscript(inputPath, outputPath, targetKb);
    await removeFile(inputPath);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="compressed-${targetKb}kb.pdf"`);
    res.on("finish", cleanupOutput);
    res.on("close", cleanupOutput);
    res.sendFile(outputPath);
  } catch (error) {
    await cleanupOutput();
    res.status(500).json({ error: error instanceof Error ? error.message : "PDF compression failed." });
  } finally {
    await removeFile(inputPath);
  }
});

const cleanupInterval = setInterval(async () => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const name of await fsp.readdir(uploadRoot).catch(() => [])) {
    const filePath = path.join(uploadRoot, name);
    const stat = await fsp.stat(filePath).catch(() => null);
    if (stat && stat.isFile() && stat.mtimeMs < cutoff) await removeFile(filePath);
  }
}, 5 * 60 * 1000);
cleanupInterval.unref();

app.listen(port, () => console.log(`PDF fallback listening on ${port}`));
