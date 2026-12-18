import { bootstrap } from "@meridianjs/framework"
import { fileURLToPath } from "node:url"
import path from "node:path"
import fs from "node:fs"
import express from "express"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, "..")

// Ensure uploads directory exists before starting
const uploadsDir = path.join(rootDir, "uploads", "issue-attachments")
fs.mkdirSync(uploadsDir, { recursive: true })

const app = await bootstrap({ rootDir })

// Serve uploaded files statically at /uploads/*
// Uploads are user content: never let the browser sniff or render non-images on this origin
app.server.use("/uploads", express.static(path.join(rootDir, "uploads"), {
  setHeaders: (res, file) => {
    res.setHeader("X-Content-Type-Options", "nosniff")
    if (!/\.(png|jpe?g|gif|webp)$/i.test(file)) res.setHeader("Content-Disposition", "attachment")
  },
}))

await app.start()

// Graceful shutdown
process.on("SIGTERM", async () => {
  await app.stop()
  process.exit(0)
})

process.on("SIGINT", async () => {
  await app.stop()
  process.exit(0)
})
