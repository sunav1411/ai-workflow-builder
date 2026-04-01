"use client";

import Uppy from "@uppy/core";
import Transloadit from "@uppy/transloadit";

type UploadCompletePayload = {
  fileName: string;
  url: string;
};

type CreateUploaderOptions = {
  allowedFileTypes: string[];
  note: string;
  onComplete: (payload: UploadCompletePayload) => void;
  onError?: (message: string) => void;
};

type TransloaditResult = {
  ssl_url?: string;
};

type TransloaditAssembly = {
  results?: Record<string, TransloaditResult[] | undefined>;
};

const findAssemblyResultUrl = (assemblies: unknown) => {
  if (!Array.isArray(assemblies)) {
    return undefined;
  }

  for (const assembly of assemblies as TransloaditAssembly[]) {
    const steps = assembly.results ? Object.values(assembly.results) : [];
    for (const results of steps) {
      const match = results?.find((result) => typeof result.ssl_url === "string");
      if (match?.ssl_url) {
        return match.ssl_url;
      }
    }
  }

  return undefined;
};

export function createUploader({
  allowedFileTypes,
  note,
  onComplete,
  onError,
}: CreateUploaderOptions) {
  const uppy = new Uppy({
    autoProceed: true,
    restrictions: {
      maxNumberOfFiles: 1,
      allowedFileTypes,
    },
  });

  uppy.use(Transloadit, {
    async assemblyOptions() {
      const response = await fetch("/api/transloadit", {
        method: "POST",
      });

      if (!response.ok) {
        const failure = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(
          failure?.error || "Unable to prepare a signed Transloadit upload."
        );
      }

      return response.json() as Promise<{ params: string; signature: string }>;
    },
  });

  uppy.setMeta({ note });

  uppy.on("complete", (result) => {
    const file = result.successful?.[0];
    const url = findAssemblyResultUrl(result.transloadit) || file?.uploadURL;

    if (!file || !url) {
      onError?.("Transloadit upload completed without a CDN URL.");
      return;
    }

    onComplete({
      fileName: file.name || "Uploaded file",
      url,
    });
  });

  uppy.on("restriction-failed", (_file, error) => {
    onError?.(error.message);
  });

  uppy.on("upload-error", (_file, error) => {
    onError?.(error.message);
  });

  uppy.on("error", (error) => {
    onError?.(error.message);
  });

  return uppy;
}
