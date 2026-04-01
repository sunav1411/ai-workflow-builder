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

export type ExtractFrameTaskPayload = {
  videoUrl: string;
  timestamp: string;
};

const resolveTimestampSeconds = async (inputPath: string, timestamp: string) => {
  const trimmed = timestamp.trim();
  if (!trimmed) {
    return 0;
  }

  if (trimmed.endsWith("%")) {
    const percent = Number.parseFloat(trimmed.slice(0, -1));
    if (Number.isNaN(percent) || percent < 0 || percent > 100) {
      throw new Error("Timestamp percentage must be between 0 and 100.");
    }

    const probe = await ffprobe(inputPath);
    const durationSeconds = probe.format.duration;

    if (!durationSeconds || Number.isNaN(durationSeconds)) {
      throw new Error("Unable to calculate timestamp percentage without video duration.");
    }

    return (durationSeconds * percent) / 100;
  }

  const seconds = Number.parseFloat(trimmed);
  if (Number.isNaN(seconds) || seconds < 0) {
    throw new Error("Timestamp must be a positive number of seconds or a percentage.");
  }

  return seconds;
};

export const extractFrameTask = task({
  id: "extract-frame-task",
  run: async (payload: ExtractFrameTaskPayload) => {
    const { tempDir, filePath } = await downloadUrlToFile(
      payload.videoUrl,
      "nextflow-frame-"
    );

    try {
      const outputPath = path.join(tempDir, "frame.jpg");
      const seconds = await resolveTimestampSeconds(filePath, payload.timestamp);

      await runFfmpeg(
        ffmpeg(filePath)
          .seekInput(seconds)
          .frames(1)
          .outputOptions(["-q:v", "2"])
          .output(outputPath)
      );

      const outputUrl = await uploadFileToTransloadit(outputPath);
      return { outputUrl };
    } finally {
      await cleanupTempDir(tempDir);
    }
  },
});
