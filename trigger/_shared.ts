import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import ffmpeg from "fluent-ffmpeg";
import mime from "mime-types";
import { Transloadit } from "transloadit";

import type { WorkflowMediaInput } from "../src/lib/workflow-api-types";

export function requireEnv(name: string) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export async function createTempDir(prefix: string) {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

export async function cleanupTempDir(tempDir: string) {
  await rm(tempDir, { recursive: true, force: true });
}

export async function downloadUrlToFile(url: string, prefix: string) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to download asset from ${url}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const mimeType =
    response.headers.get("content-type")?.split(";")[0] ||
    mime.lookup(url) ||
    "application/octet-stream";

  const extension = mime.extension(mimeType) || "bin";
  const tempDir = await createTempDir(prefix);
  const filePath = path.join(tempDir, `input.${extension}`);
  await writeFile(filePath, buffer);

  return {
    tempDir,
    filePath,
    buffer,
    mimeType,
  };
}

export async function ffprobe(inputPath: string) {
  return new Promise<ffmpeg.FfprobeData>((resolve, reject) => {
    ffmpeg.ffprobe(inputPath, (error, data) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(data);
    });
  });
}

export async function runFfmpeg(command: ffmpeg.FfmpegCommand) {
  return new Promise<void>((resolve, reject) => {
    command.on("end", () => resolve()).on("error", reject).run();
  });
}

export function normalizeBase64(value: string) {
  const commaIndex = value.indexOf(",");
  return commaIndex >= 0 ? value.slice(commaIndex + 1) : value;
}

export async function mediaInputToInlineData(input: WorkflowMediaInput) {
  if (input.base64) {
    return {
      mimeType: input.mimeType || "image/png",
      data: normalizeBase64(input.base64),
    };
  }

  if (!input.url) {
    throw new Error("Image input requires either a URL or a base64 payload.");
  }

  if (input.url.startsWith("data:")) {
    const match = input.url.match(/^data:(.+?);base64,(.+)$/);
    if (!match) {
      throw new Error("Unsupported data URL image format.");
    }

    return {
      mimeType: match[1],
      data: match[2],
    };
  }

  const response = await fetch(input.url);
  if (!response.ok) {
    throw new Error(`Failed to download image from ${input.url}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const mimeType =
    input.mimeType ||
    response.headers.get("content-type")?.split(";")[0] ||
    mime.lookup(input.url) ||
    "image/png";

  return {
    mimeType: String(mimeType),
    data: buffer.toString("base64"),
  };
}

export async function uploadFileToTransloadit(filePath: string) {
  const authKey =
    process.env.TRANSLOADIT_AUTH_KEY || process.env.TRANSLOADIT_KEY;
  const authSecret =
    process.env.TRANSLOADIT_AUTH_SECRET || process.env.TRANSLOADIT_SECRET;

  if (!authKey) {
    throw new Error(
      "Missing required environment variable: TRANSLOADIT_AUTH_KEY or TRANSLOADIT_KEY"
    );
  }

  if (!authSecret) {
    throw new Error(
      "Missing required environment variable: TRANSLOADIT_AUTH_SECRET or TRANSLOADIT_SECRET"
    );
  }

  const client = new Transloadit({
    authKey,
    authSecret,
  });

  const assembly = await client.createAssembly({
    files: {
      file: filePath,
    },
    params: {
      steps: {
        ":original": {
          robot: "/upload/handle",
        },
      },
    },
    waitForCompletion: true,
  });

  const upload = assembly.results?.[":original"]?.[0];
  if (!upload?.ssl_url) {
    throw new Error("Transloadit upload did not return an output URL.");
  }

  return upload.ssl_url;
}

export async function fileToBase64(filePath: string) {
  const buffer = await readFile(filePath);
  return buffer.toString("base64");
}
