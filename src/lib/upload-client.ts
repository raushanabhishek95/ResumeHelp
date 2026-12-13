interface UploadedResumeMetadata {
  resume_file_path: string;
  resume_original_name: string;
  resume_mime_type: string;
  resume_size_bytes: number;
}

export async function uploadResumeToSignedUrl(
  file: File,
  flow: "order" | "free-check",
  onProgress: (percent: number) => void
): Promise<UploadedResumeMetadata> {
  onProgress(5);

  const initRes = await fetch("/api/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      flow,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
    }),
  });

  const initData = await initRes.json().catch(() => ({}));
  if (!initRes.ok) {
    throw new Error(
      initData.error || "Could not prepare resume upload. Please try again."
    );
  }

  const { path, signedUrl, mimeType } = initData as {
    path: string;
    signedUrl: string;
    mimeType: string;
  };

  await new Promise<void>((resolve, reject) => {
    const formData = new FormData();
    formData.append("cacheControl", "3600");
    formData.append("", file);

    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("x-upsert", "false");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(95, Math.max(10, Math.round((event.loaded / event.total) * 90) + 5));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error("Resume upload failed. Please try again."));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading your resume."));
    };

    xhr.send(formData);
  });

  return {
    resume_file_path: path,
    resume_original_name: file.name,
    resume_mime_type: mimeType,
    resume_size_bytes: file.size,
  };
}
