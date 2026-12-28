// Shared with the upload button, so keep it free of server imports.
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 5;

// Documents, PDFs and images. No SVG or HTML: they can carry scripts.
export const FILE_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".odt": "application/vnd.oasis.opendocument.text",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

// Archives are for project files only.
export const ARCHIVE_TYPES: Record<string, string> = { ".zip": "application/zip", ".rar": "application/vnd.rar" };
