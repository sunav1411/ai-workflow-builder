import path from "node:path";

import ffmpeg from "fluent-ffmpeg";
import { task } from "@trigger.dev/sdk/v3";

import {
  cleanupTempDir,
  downloadUrlToFile,
  ffprobe,
  runFfmpeg,
  uploadFileToTransloadit,
} from "./_shared";

export type CropImageTaskPayload = {
  imageUrl: string;
  x_percent: number;
  y_percent: number;
  width_percent: number;
  height_percent: number;
};

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

export const cropImageTask = task({
  id: "crop-image-task",
  run: async (payload: CropImageTaskPayload) => {
    const { tempDir, filePath } = await downloadUrlToFile(
      payload.imageUrl,
      "nextflow-crop-"
    );

    try {
      const probe = await ffprobe(filePath);
      const videoStream = probe.streams.find(
        (stream) => typeof stream.width === "number" && typeof stream.height === "number"
      );

      if (!videoStream?.width || !videoStream?.height) {
        throw new Error("Unable to determine image dimensions for crop operation.");
      }

      const sourceWidth = videoStream.width;
      const sourceHeight = videoStream.height;

      const cropWidth = Math.max(
        1,
        Math.round((sourceWidth * clampPercent(payload.width_percent)) / 100)
      );
      const cropHeight = Math.max(
        1,
        Math.round((sourceHeight * clampPercent(payload.height_percent)) / 100)
      );
      const cropX = Math.min(
        sourceWidth - cropWidth,
        Math.max(0, Math.round((sourceWidth * clampPercent(payload.x_percent)) / 100))
      );
      const cropY = Math.min(
        sourceHeight - cropHeight,
        Math.max(0, Math.round((sourceHeight * clampPercent(payload.y_percent)) / 100))
      );

      const outputPath = path.join(tempDir, "cropped.png");

      await runFfmpeg(
        ffmpeg(filePath)
          .outputOptions(["-vf", `crop=${cropWidth}:${cropHeight}:${cropX}:${cropY}`])
          .frames(1)
          .output(outputPath)
      );

      const outputUrl = await uploadFileToTransloadit(outputPath);

      return { outputUrl };
    } finally {
      await cleanupTempDir(tempDir);
    }
  },
});
